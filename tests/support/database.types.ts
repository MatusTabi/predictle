import type { Client } from '@libsql/client';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';
import type * as schema from '../../db/schema';

export type DatabaseFixture = {
    client: Client;
    db: LibSQLDatabase<typeof schema>;
    close: () => void;
};
