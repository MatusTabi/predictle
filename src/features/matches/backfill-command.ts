import { createClient } from '@libsql/client';
import { open, realpath, stat } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseDatabaseConfiguration } from '@/shared/server/configuration';
import { backfillDocumentSchema } from './backfill-command.schema';
import type {
    BackfillCommandEnvironment,
    BackfillDocument,
} from './backfill-command.types';
import { createMatchStartBackfill } from './backfill';

export class BackfillCommandError extends Error {}

const backfillCommandHelp = `Usage:
  bun run db:backfill preview --database URL --plan PRIVATE_FILE
  bun run db:backfill apply --database URL --plan PRIVATE_FILE --confirm-database URL

Use an existing local file or a libsql:// / https:// Turso target.
Remote authentication: BACKFILL_DATABASE_AUTH_TOKEN (environment only).
No .env loading, default database, schema migration or automatic backup.
Pause application/cron writes, verify a fresh backup and rehearse on a restored
copy before applying to an original. Review the private JSON plan before apply.
Plans are target-bound, created exclusively with mode 0600 and never overwritten.
After any apply error, inspect the target before retrying: commit may be unknown.`;

const canonicalDatabase = async (
    database: string,
    environment: BackfillCommandEnvironment,
) => {
    let configuration;

    try {
        configuration = parseDatabaseConfiguration({
            DATABASE_URL: database,
            DATABASE_AUTH_TOKEN: environment.BACKFILL_DATABASE_AUTH_TOKEN,
        });
    } catch {
        throw new BackfillCommandError(
            'Invalid explicit database target or BACKFILL_DATABASE_AUTH_TOKEN. Tokens must be supplied only through the environment.',
        );
    }

    if (new URL(configuration.url).protocol === 'file:') {
        try {
            const input = configuration.url.slice('file:'.length);

            const path = input.startsWith('/')
                ? fileURLToPath(configuration.url)
                : resolve(decodeURIComponent(input));

            const canonical = await realpath(path);

            if (!(await stat(canonical)).isFile()) {
                throw new BackfillCommandError('Not a file.');
            }

            return { url: pathToFileURL(canonical).href };
        } catch {
            throw new BackfillCommandError(
                'The local database must be an existing regular file.',
            );
        }
    }

    const url = new URL(configuration.url);

    if (url.pathname !== '' && url.pathname !== '/') {
        throw new BackfillCommandError(
            'Remote database URLs must not contain a path.',
        );
    }

    return {
        url: `${url.protocol}//${url.host}`,
        authToken: configuration.authToken,
    };
};

const readPlan = async (path: string): Promise<BackfillDocument> => {
    try {
        const file = await open(path, 'r');

        try {
            const metadata = await file.stat();

            if (!metadata.isFile() || (metadata.mode & 0o077) !== 0) {
                throw new BackfillCommandError('Plan is not private.');
            }

            return backfillDocumentSchema.parse(
                JSON.parse(await file.readFile('utf8')),
            );
        } finally {
            await file.close();
        }
    } catch {
        throw new BackfillCommandError(
            'Cannot read a valid private v1 plan. Use a regular JSON file with permissions 0600.',
        );
    }
};

const writePlan = async (path: string, document: BackfillDocument) => {
    const file = await open(path, 'wx', 0o600).catch(() => {
        throw new BackfillCommandError(
            'Cannot create private plan. Choose a new file in an existing private directory; existing files are never overwritten.',
        );
    });

    try {
        await file.writeFile(`${JSON.stringify(document, null, 2)}\n`);
        await file.sync();
    } catch {
        throw new BackfillCommandError(
            'Cannot finish writing the plan. Do not apply a partial file; create a new preview.',
        );
    } finally {
        await file.close();
    }
};

/** Explicit maintenance boundary; no default target, dotenv or application runtime. */
export const runBackfillCommand = async (
    args: ReadonlyArray<string>,
    environment: BackfillCommandEnvironment,
): Promise<string> => {
    let parsed;

    try {
        parsed = parseArgs({
            args: [...args],
            allowPositionals: true,
            strict: true,
            options: {
                database: { type: 'string' },
                plan: { type: 'string' },
                'confirm-database': { type: 'string' },
                help: { type: 'boolean' },
            },
        });
    } catch {
        throw new BackfillCommandError(
            'Invalid backfill arguments. Run db:backfill --help.',
        );
    }

    if (parsed.values.help) {
        return backfillCommandHelp;
    }

    const [mode] = parsed.positionals;

    const { database, plan, 'confirm-database': confirmation } = parsed.values;

    if (
        parsed.positionals.length !== 1 ||
        (mode !== 'preview' && mode !== 'apply') ||
        !database ||
        !plan ||
        (mode === 'apply' && confirmation !== database) ||
        (mode === 'preview' && confirmation !== undefined)
    ) {
        throw new BackfillCommandError(
            'Specify preview/apply, --database and --plan. Apply also requires --confirm-database with the exact same URL.',
        );
    }

    const target = await canonicalDatabase(database, environment);

    const planPath = isAbsolute(plan) ? plan : resolve(plan);

    // Validate the document and its target before opening a database connection.
    const document = mode === 'apply' ? await readPlan(planPath) : undefined;

    if (document && document.database !== target.url) {
        throw new BackfillCommandError(
            'Plan belongs to a different database. Generate and review a preview for this target.',
        );
    }

    const client = createClient(target);

    try {
        const backfill = createMatchStartBackfill(client);

        let current;

        try {
            current = await backfill.preview();
        } catch {
            throw new BackfillCommandError(
                'Cannot preview match starts. Check access, migration 0003, legacy Bratislava times and conflicting canonical starts. No backfill was applied.',
            );
        }

        if (mode === 'preview') {
            await writePlan(planPath, {
                version: 1,
                database: target.url,
                createdAt: new Date().toISOString(),
                matches: [...current],
            });

            return `Preview saved privately: ${current.length} matches, ${current.filter((entry) => entry.source.starts_at === null).length} missing starts. Database rows unchanged. Review the JSON plan before apply.`;
        }

        if (!document) {
            throw new BackfillCommandError('A reviewed plan is required.');
        }

        const result = await backfill.apply(document.matches).catch(() => {
            throw new BackfillCommandError(
                'Unable to confirm match start backfill. Verify target state before retrying; the commit outcome may be unknown.',
            );
        });

        return `Backfill confirmed: ${result.matched} matches, ${result.updated} starts updated. Coverage, preserved match/prediction data, foreign keys and integrity checked before commit.`;
    } finally {
        client.close();
    }
};
