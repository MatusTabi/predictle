import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from '../../db/schema';
import { createSchemaStatements } from './schema';
import type { DatabaseFixture } from './database.types';

/** No URL or token input: every fixture owns a new in-memory database. */
export const createTestDatabase = async (): Promise<DatabaseFixture> => {
    const client = createClient({ url: ':memory:' });

    try {
        await client.execute('PRAGMA foreign_keys = ON');
        await client.batch(await createSchemaStatements(), 'write');

        return {
            client,
            db: drizzle(client, { schema }),
            close: () => client.close(),
        };
    } catch (error) {
        client.close();

        throw error;
    }
};
