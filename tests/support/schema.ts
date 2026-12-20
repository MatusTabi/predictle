import {
    generateSQLiteDrizzleJson,
    generateSQLiteMigration,
} from 'drizzle-kit/api';
import * as schema from '../../db/schema';

/** Source-schema DDL for disposable databases, not migration verification. */
export const createSchemaStatements = async (): Promise<string[]> => {
    const empty = await generateSQLiteDrizzleJson({});
    const current = await generateSQLiteDrizzleJson(schema);

    return generateSQLiteMigration(empty, current);
};
