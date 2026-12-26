import { expect, test } from 'bun:test';
import { resolve } from 'node:path';

test('exported Next adapters delegate to verified production operations (12 isolated scenarios)', () => {
    const child = Bun.spawnSync(
        [
            process.execPath,
            '--no-env-file',
            'test',
            './tests/support/action-adapters.probe.test.ts',
        ],
        {
            cwd: resolve(import.meta.dir, '../..'),
            env: {
                PATH: process.env.PATH,
                NODE_ENV: 'test',
                DATABASE_URL: 'libsql://never-contact.example.invalid',
                DATABASE_AUTH_TOKEN: 'dummy-token',
            },
            stdout: 'pipe',
            stderr: 'pipe',
        },
    );
    const output = child.stdout.toString() + child.stderr.toString();

    expect(output).toContain('12 pass');
    expect(output).toContain('0 fail');
    expect(child.exitCode).toBe(0);
});
