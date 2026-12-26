import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import {
    copyFile,
    mkdir,
    mkdtemp,
    rm,
    symlink,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');

const withKnipFixture = async (
    run: (directory: string) => Promise<void>,
): Promise<void> => {
    const directory = await mkdtemp(
        join(
            existsSync('/tmp/opencode') ? '/tmp/opencode' : tmpdir(),
            'predictle-knip-',
        ),
    );

    try {
        await symlink(
            join(root, 'node_modules'),
            join(directory, 'node_modules'),
            'dir',
        );
        await writeFile(
            join(directory, 'package.json'),
            JSON.stringify({
                name: 'knip-fixture',
                private: true,
                dependencies: { 'drizzle-kit': '0.31.10', clsx: '2.1.1' },
            }),
        );
        await copyFile(join(root, 'knip.json'), join(directory, 'knip.json'));
        await mkdir(join(directory, 'db/schema'), { recursive: true });
        await writeFile(
            join(directory, 'db/schema/index.ts'),
            'export const schema = {};\n',
        );
        await run(directory);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
};

const runKnip = (cwd: string) =>
    Bun.spawnSync(
        [
            join(root, 'node_modules/.bin/knip'),
            '--no-exit-code',
            '--no-progress',
        ],
        {
            cwd,
            env: {
                NODE_ENV: 'test',
                PATH: process.env.PATH,
                DATABASE_URL: 'libsql://never-contact.example.invalid',
            },
            stdout: 'pipe',
            stderr: 'pipe',
        },
    );

describe('report-only Knip without protected configuration execution', () => {
    test('prints findings without a failure exit and never executes database config', async () => {
        await withKnipFixture(async (directory) => {
            const marker = join(directory, 'forbidden-config-executed');
            await writeFile(
                join(directory, 'drizzle.config.ts'),
                `
                import { writeFileSync } from 'node:fs';
                import './db/index';
                writeFileSync(${JSON.stringify(marker)}, 'must-not-happen');
                throw new Error('Forbidden database configuration executed');
                export default { schema: './db/schema/index.ts' };
            `,
            );
            await writeFile(
                join(directory, 'db/index.ts'),
                `
                import { writeFileSync } from 'node:fs';
                writeFileSync(${JSON.stringify(marker)}, 'must-not-happen');
                export const db = {};
            `,
            );
            await writeFile(
                join(directory, '.env'),
                'DATABASE_URL=file:forbidden.db\n',
            );
            await writeFile(
                join(directory, 'unused.ts'),
                'export const unused = 1;\n',
            );

            const result = runKnip(directory);
            const output = result.stdout.toString() + result.stderr.toString();

            expect(result.exitCode).toBe(0);
            expect(output).toContain('unused.ts');
            expect(output).toContain('clsx');
            expect(existsSync(marker)).toBe(false);
            expect(existsSync(join(directory, 'forbidden.db'))).toBe(false);
        });
    });

    test('preserves configuration error failures', async () => {
        await withKnipFixture(async (directory) => {
            await writeFile(join(directory, 'knip.json'), '{ invalid JSON');

            expect(runKnip(directory).exitCode).toBe(2);
        });
    });
});
