import { describe, expect, test } from 'bun:test';
import {
    parseAuthConfiguration,
    parseCronSecret,
    parseDatabaseConfiguration,
} from '../../../lib/server/configuration';
import type { Environment } from '../../../lib/server/config.types';

const auth = {
    NEXTAUTH_SECRET: 'test-only-session-secret',
    GOOGLE_CLIENT_ID: 'test-only-google-client',
    GOOGLE_CLIENT_SECRET: 'test-only-google-secret',
};

describe('database configuration without connections', () => {
    test('accepts explicit development files without unrelated auth settings', () => {
        for (const url of ['file:development.db', 'file:/tmp/example.db']) {
            expect(parseDatabaseConfiguration({ DATABASE_URL: url })).toEqual({
                url,
                authToken: undefined,
            });
        }
    });

    test.each([
        'libsql://database.example.invalid',
        'https://database.example.invalid',
    ])('requires a token for %s in development and production', (url) => {
        for (const NODE_ENV of ['development', 'production']) {
            expect(() =>
                parseDatabaseConfiguration({ DATABASE_URL: url, NODE_ENV }),
            ).toThrow('DATABASE_AUTH_TOKEN');

            expect(
                parseDatabaseConfiguration({
                    DATABASE_URL: url,
                    DATABASE_AUTH_TOKEN: 'dummy-token',
                    NODE_ENV,
                }),
            ).toEqual({ url, authToken: 'dummy-token' });
        }
    });

    test.each([
        '',
        ' ',
        ':memory:',
        'file:',
        'file:/',
        'file::memory:',
        'file:/%3Amemory%3A',
        'file:bad%escape',
        'file:temp.db?mode=memory',
        'file://other-host/temp.db',
        'http://database.example.invalid',
        'ws://database.example.invalid',
        'libsql://database.example.invalid?tls=0',
        'libsql://user:private-password@database.example.invalid',
        'https://database.example.invalid#private-fragment',
    ])('rejects unsupported database URL %s safely', (url) => {
        expect(() =>
            parseDatabaseConfiguration({
                DATABASE_URL: url,
                DATABASE_AUTH_TOKEN: 'dummy-token',
            }),
        ).toThrow('DATABASE_URL');
    });

    test('rejects missing URLs, invalid modes, and file tokens', () => {
        expect(() => parseDatabaseConfiguration({})).toThrow('DATABASE_URL');
        expect(() =>
            parseDatabaseConfiguration({
                DATABASE_URL: 'file:temp.db',
                NODE_ENV: 'invalid-mode',
            }),
        ).toThrow('NODE_ENV');
        expect(() =>
            parseDatabaseConfiguration({
                DATABASE_URL: 'file:temp.db',
                DATABASE_AUTH_TOKEN: 'dummy-token',
            }),
        ).toThrow('DATABASE_AUTH_TOKEN');
    });

    test('rejects driver-normalized URL input before values can reach driver errors', () => {
        const urls = [
            ' https://database.example.invalid',
            'https://database.example.invalid ',
            '\thttps://database.example.invalid',
            'https://database.exam\nple.invalid',
            'https://database.example.invalid/\u0000',
            'https://database.example.invalid/\u007f',
            'file:\n/tmp/example.db',
            'file:example.db\t',
            'https:database.example.invalid',
            'https:///database.example.invalid',
            'https://@database.example.invalid',
            'https://database.example.invalid#',
            'https://database.example.invalid?',
            'https://database.example.invalid/%FF',
            'https://database.example.invalid/%00',
        ];

        for (const url of urls) {
            expect(() =>
                parseDatabaseConfiguration({
                    DATABASE_URL: url,
                    DATABASE_AUTH_TOKEN: url.startsWith('file:')
                        ? undefined
                        : 'dummy-token',
                }),
            ).toThrow('Invalid server configuration: DATABASE_URL.');
        }
    });

    test.each(['', ' ', ' padded-token '])(
        'rejects blank/padded remote tokens',
        (token) => {
            expect(() =>
                parseDatabaseConfiguration({
                    DATABASE_URL: 'libsql://database.example.invalid',
                    DATABASE_AUTH_TOKEN: token,
                }),
            ).toThrow('DATABASE_AUTH_TOKEN');
        },
    );

    test('memory is available only in the explicit production-build phase', () => {
        const build = {
            DATABASE_URL: 'file::memory:',
            NODE_ENV: 'production',
            NEXT_PHASE: 'phase-production-build',
        };

        expect(parseDatabaseConfiguration(build)).toEqual({
            url: 'file::memory:',
            authToken: undefined,
        });

        const invalid: Environment[] = [
            { ...build, NEXT_PHASE: undefined },
            { ...build, NEXT_PHASE: 'phase-production-server' },
            { ...build, NODE_ENV: 'test' },
            { ...build, NODE_ENV: 'development' },
            { ...build, DATABASE_AUTH_TOKEN: 'dummy-token' },
            { ...build, DATABASE_URL: ':memory:' },
        ];

        for (const environment of invalid) {
            expect(() => parseDatabaseConfiguration(environment)).toThrow(
                'Invalid server configuration',
            );
        }
    });

    test('a valid local file configuration builds against memory without changing its input', () => {
        const environment = Object.freeze({
            NODE_ENV: 'production',
            NEXT_PHASE: 'phase-production-build',
            DATABASE_URL: 'file:local.db',
        });

        expect(parseDatabaseConfiguration(environment)).toEqual({
            url: 'file::memory:',
            authToken: undefined,
        });
        expect(environment.DATABASE_URL).toBe('file:local.db');
    });

    test.each(['file:local.db', 'file:/tmp/example.db', 'FILE:local.db'])(
        'build-only isolation accepts validated local target %s',
        (DATABASE_URL) => {
            expect(
                parseDatabaseConfiguration({
                    NODE_ENV: 'production',
                    NEXT_PHASE: 'phase-production-build',
                    DATABASE_URL,
                }),
            ).toEqual({ url: 'file::memory:', authToken: undefined });
        },
    );

    test.each([
        'file:',
        'file:/',
        'file:bad%escape',
        'file://other-host/local.db',
        'file:local.db?mode=memory',
        'file:local.db#fragment',
        'file:/%3Amemory%3A',
        ' file:local.db',
        'file:\nlocal.db',
    ])(
        'build isolation does not hide malformed local target %s',
        (DATABASE_URL) => {
            expect(() =>
                parseDatabaseConfiguration({
                    NODE_ENV: 'production',
                    NEXT_PHASE: 'phase-production-build',
                    DATABASE_URL,
                }),
            ).toThrow('DATABASE_URL');
        },
    );

    test('a build still requires an explicit URL and rejects local database tokens', () => {
        const build = {
            NODE_ENV: 'production',
            NEXT_PHASE: 'phase-production-build',
        };

        expect(() => parseDatabaseConfiguration(build)).toThrow('DATABASE_URL');
        expect(() =>
            parseDatabaseConfiguration({
                ...build,
                DATABASE_URL: 'file:local.db',
                DATABASE_AUTH_TOKEN: 'dummy-token',
            }),
        ).toThrow('DATABASE_AUTH_TOKEN');
    });

    test('development and remote build targets are not silently replaced', () => {
        expect(
            parseDatabaseConfiguration({
                NODE_ENV: 'development',
                NEXT_PHASE: 'phase-production-build',
                DATABASE_URL: 'file:local.db',
            }),
        ).toEqual({ url: 'file:local.db', authToken: undefined });
        expect(
            parseDatabaseConfiguration({
                NODE_ENV: 'production',
                NEXT_PHASE: 'phase-production-build',
                DATABASE_URL: 'libsql://database.example.invalid',
                DATABASE_AUTH_TOKEN: 'dummy-token',
            }),
        ).toEqual({
            url: 'libsql://database.example.invalid',
            authToken: 'dummy-token',
        });
    });

    test('runtime deployment rejects file databases', () => {
        expect(() =>
            parseDatabaseConfiguration({
                NODE_ENV: 'production',
                DATABASE_URL: 'file:development.db',
            }),
        ).toThrow('DATABASE_URL');

        expect(() =>
            parseDatabaseConfiguration({
                NODE_ENV: 'production',
                NEXT_PHASE: 'phase-production-server',
                DATABASE_URL: 'file:local.db',
            }),
        ).toThrow('DATABASE_URL');
    });

    test('errors never disclose URL credentials, tokens, or unknown values', () => {
        expect(() =>
            parseDatabaseConfiguration({
                DATABASE_URL: 'https://user:private-password@example.invalid',
                DATABASE_AUTH_TOKEN: ' private-token ',
                UNRELATED_SECRET: 'private-unrelated-value',
            }),
        ).toThrow(
            'Invalid server configuration: DATABASE_AUTH_TOKEN, DATABASE_URL.',
        );
    });
});

describe('authentication and cron configuration', () => {
    test('auth needs no database/cron/provider configuration', () => {
        expect(parseAuthConfiguration(auth)).toEqual({
            secret: auth.NEXTAUTH_SECRET,
            googleClientId: auth.GOOGLE_CLIENT_ID,
            googleClientSecret: auth.GOOGLE_CLIENT_SECRET,
        });
    });

    test.each(['NEXTAUTH_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])(
        'rejects missing and blank %s',
        (field) => {
            for (const value of [undefined, '', ' ']) {
                expect(() =>
                    parseAuthConfiguration({ ...auth, [field]: value }),
                ).toThrow(`Invalid server configuration: ${field}.`);
            }
        },
    );

    test('validates optional auth origins without exposing their values', () => {
        expect(() =>
            parseAuthConfiguration({
                ...auth,
                NEXTAUTH_URL: 'http://localhost:3000',
            }),
        ).not.toThrow();
        expect(() =>
            parseAuthConfiguration({
                ...auth,
                NODE_ENV: 'production',
                NEXTAUTH_URL: 'https://app.example.invalid',
            }),
        ).not.toThrow();

        for (const NEXTAUTH_URL of [
            '',
            'not-an-origin',
            'http://app.example.invalid',
            'https://user:private-password@example.invalid',
        ]) {
            expect(() =>
                parseAuthConfiguration({
                    ...auth,
                    NODE_ENV: 'production',
                    NEXTAUTH_URL,
                }),
            ).toThrow('Invalid server configuration: NEXTAUTH_URL.');
        }
    });

    test('missing/blank cron settings disable scoring without changing secrets', () => {
        expect(parseCronSecret({})).toBeUndefined();
        expect(parseCronSecret({ CRON_SECRET: '' })).toBeUndefined();
        expect(parseCronSecret({ CRON_SECRET: '  ' })).toBeUndefined();
        expect(parseCronSecret({ CRON_SECRET: 'dummy-cron-token' })).toBe(
            'dummy-cron-token',
        );
    });

    test('parsing never mutates its explicit environment input', () => {
        const environment = Object.freeze({ DATABASE_URL: 'file:temp.db' });

        parseDatabaseConfiguration(environment);

        expect(environment).toEqual({ DATABASE_URL: 'file:temp.db' });
    });
});
