import { loadEnvFile } from 'node:process';
import type { Config } from 'drizzle-kit';
import generation from './drizzle.generate.config';
import { parseDatabaseConfiguration } from './lib/server/configuration';

try {
    loadEnvFile('.env');
} catch (error) {
    if (
        typeof error !== 'object' ||
        error === null ||
        !('code' in error) ||
        error.code !== 'ENOENT'
    ) {
        throw new Error('Cannot load migration environment configuration.');
    }
}

const database = parseDatabaseConfiguration(process.env);

export default {
    ...generation,
    dbCredentials: {
        url: database.url,
        authToken: database.authToken,
    },
} satisfies Config;
