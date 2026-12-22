import { describe, expect, test } from 'bun:test';
import { createClient } from '@libsql/client';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

describe('test persistence guards', () => {
    test.each([
        'file:/not-a-test-database.db',
        'file:local.db',
        'libsql://never-contact.example.invalid',
        'https://never-contact.example.invalid',
    ])('rejects %s before client creation', (url) => {
        expect(() => createClient({ url })).toThrow('in-memory');
    });

    test('rejects tokens and sync targets even for memory clients', () => {
        expect(() =>
            createClient({ url: ':memory:', authToken: 'dummy' }),
        ).toThrow('in-memory');
        expect(() =>
            createClient({
                url: ':memory:',
                syncUrl: 'libsql://never-contact.example.invalid',
            }),
        ).toThrow('in-memory');
    });

    test.each([
        '../../db/index.ts',
        '../../db/seed.ts',
        '../../drizzle.config.ts',
        '../../lib/server/config.ts',
        '../../src/shared/server/database.ts',
        '../../src/shared/server/config.ts',
    ])('blocks importing %s', async (specifier) => {
        await expect(import(specifier)).rejects.toThrow('Tests cannot import');
    });

    test('blocks alternate unguarded client entry points', async () => {
        const specifier = '@libsql/client/sqlite3';

        await expect(import(specifier)).rejects.toThrow('guarded');
    });

    test('ignores dotenv files and hostile inherited database settings', async () => {
        const directory = await mkdtemp(
            join(
                existsSync('/tmp/opencode') ? '/tmp/opencode' : tmpdir(),
                'predictle-guard-',
            ),
        );

        try {
            await writeFile(
                join(directory, '.env'),
                'PREDICTLE_ENV_LEAK=should-not-load\n',
            );
            await writeFile(
                join(directory, 'probe.test.ts'),
                `
                import { expect, test } from 'bun:test';
                test('sanitized fixture environment', () => {
                    expect(process.env.PREDICTLE_ENV_LEAK).toBeUndefined();
                    expect(process.env.DATABASE_URL).toBe(':memory:');
                    expect(process.env.DATABASE_AUTH_TOKEN).toBeUndefined();
                });
            `,
            );

            const child = Bun.spawnSync(
                [
                    process.execPath,
                    '--no-env-file',
                    'test',
                    '--preload',
                    resolve(import.meta.dir, '../support/setup.ts'),
                    './probe.test.ts',
                ],
                {
                    cwd: directory,
                    env: {
                        NODE_ENV: 'test',
                        PATH: process.env.PATH,
                        DATABASE_URL: 'libsql://never-contact.example.invalid',
                        DATABASE_AUTH_TOKEN: 'dummy-token',
                    },
                    stdout: 'pipe',
                    stderr: 'pipe',
                },
            );

            expect(child.exitCode).toBe(0);
            expect(child.stderr.toString()).toContain('1 pass');
        } finally {
            await rm(directory, { recursive: true, force: true });
        }
    });
});
