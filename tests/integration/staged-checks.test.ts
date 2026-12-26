import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');

const git = (cwd: string, ...args: string[]): string => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });

    if (result.status !== 0) {
        throw new Error('Disposable Git fixture command failed.');
    }

    return result.stdout;
};

const runHook = (cwd: string) =>
    spawnSync('sh', [join(root, '.husky/pre-commit')], {
        cwd,
        env: {
            NODE_ENV: 'test',
            PATH: `${join(root, 'node_modules/.bin')}${delimiter}${process.env.PATH ?? ''}`,
        },
        encoding: 'utf8',
    });

const withRepository = async (
    run: (cwd: string) => Promise<void>,
): Promise<void> => {
    const directory = await mkdtemp(
        join(
            existsSync('/tmp/opencode') ? '/tmp/opencode' : tmpdir(),
            'predictle-hook-',
        ),
    );

    try {
        git(directory, 'init', '-q');
        await writeFile(join(directory, '.prettierignore'), 'ignored.json\n');
        await writeFile(
            join(directory, 'eslint.config.mjs'),
            `export default [{ files: ['**/*.ts'], rules: { 'no-debugger': 'error' } }];\n`,
        );
        await run(directory);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
};

describe('direct Husky staged-file checks', () => {
    test('executes both tools and preserves ESLint failures and the index', async () => {
        await withRepository(async (cwd) => {
            await writeFile(join(cwd, 'two words.ts'), 'debugger;\n');
            git(cwd, 'add', '--', 'two words.ts');

            const before = git(cwd, 'ls-files', '--stage', '-z');

            expect(runHook(cwd).status).not.toBe(0);
            expect(git(cwd, 'ls-files', '--stage', '-z')).toBe(before);

            await writeFile(
                join(cwd, 'two words.ts'),
                'export const value = 1;\n',
            );
            git(cwd, 'add', '--', 'two words.ts');

            expect(runHook(cwd).status).toBe(0);
        });
    });

    test('does nothing for an empty stage', async () => {
        await withRepository(async (cwd) => {
            expect(runHook(cwd).status).toBe(0);
        });
    });

    test('handles spaces, option-like filenames, and ignored files', async () => {
        await withRepository(async (cwd) => {
            for (const file of ['score rules.ts', '--odd.ts']) {
                await writeFile(join(cwd, file), 'export const value = 1;\n');
                git(cwd, 'add', '--', file);
            }

            await writeFile(join(cwd, 'ignored.json'), 'not-json');
            git(cwd, 'add', 'ignored.json');

            expect(runHook(cwd).status).toBe(0);
        });
    });

    test('rejects partial staging without modifying the index', async () => {
        await withRepository(async (cwd) => {
            await writeFile(
                join(cwd, 'partial.ts'),
                'export const original = 1;\n',
            );
            git(cwd, 'add', 'partial.ts');

            const before = git(cwd, 'ls-files', '--stage', '-z');

            await writeFile(
                join(cwd, 'partial.ts'),
                'export const edited = 2;\n',
            );

            const result = runHook(cwd);

            expect(result.status).not.toBe(0);
            expect(result.stderr).toContain('Partially staged');
            expect(git(cwd, 'ls-files', '--stage', '-z')).toBe(before);
        });
    });

    test('skips staged deletions', async () => {
        await withRepository(async (cwd) => {
            await writeFile(
                join(cwd, 'deleted.ts'),
                'export const value = 1;\n',
            );
            git(cwd, 'add', 'deleted.ts');
            git(
                cwd,
                '-c',
                'user.name=Fixture',
                '-c',
                'user.email=fixture@example.invalid',
                '-c',
                'core.hooksPath=/dev/null',
                'commit',
                '-qm',
                'Fixture',
            );
            git(cwd, 'rm', '-q', 'deleted.ts');

            expect(runHook(cwd).status).toBe(0);
        });
    });

    test('preserves formatting failures and staged content', async () => {
        await withRepository(async (cwd) => {
            await writeFile(join(cwd, 'failure.ts'), 'export const value=1;\n');
            git(cwd, 'add', 'failure.ts');

            const before = git(cwd, 'ls-files', '--stage', '-z');

            expect(runHook(cwd).status).not.toBe(0);
            expect(git(cwd, 'ls-files', '--stage', '-z')).toBe(before);
        });
    });
});
