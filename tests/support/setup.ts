import { mock } from 'bun:test';
import { plugin } from 'bun';
import * as libsql from '@libsql/client';

const createClient = libsql.createClient;

mock.module('@libsql/client', () => ({
    ...libsql,
    createClient: (configuration: libsql.Config) => {
        if (
            configuration.url !== ':memory:' ||
            configuration.authToken ||
            configuration.syncUrl
        ) {
            throw new Error(
                'Tests may create only independent in-memory libSQL clients.',
            );
        }

        return createClient(configuration);
    },
}));

plugin({
    name: 'protect-application-databases-in-tests',
    setup(build) {
        build.onResolve({ filter: /^@libsql\/client\// }, () => {
            throw new Error(
                'Tests must use the guarded @libsql/client entry point.',
            );
        });

        build.onLoad(
            {
                filter: /\/(?:db\/(?:index|seed)|drizzle\.config|lib\/server\/config|src\/shared\/server\/(?:database|config))\.ts$/,
            },
            () => {
                throw new Error(
                    'Tests cannot import the application database, seed, or migration config.',
                );
            },
        );
    },
});

// Even accidental environment-based clients must not inherit application targets.
process.env.DATABASE_URL = ':memory:';
delete process.env.DATABASE_AUTH_TOKEN;
