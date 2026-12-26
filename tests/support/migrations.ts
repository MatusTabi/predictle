import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { resolve } from 'node:path';
import * as schema from '../../db/schema';
import type { DatabaseFixture } from './database.types';

export const migrationsFolder = resolve(import.meta.dir, '../../drizzle');

export const baselineMigration = () => {
    const baseline = readMigrationFiles({ migrationsFolder })[0];

    if (!baseline) {
        throw new Error('The immutable initial migration is missing.');
    }

    return baseline;
};

/** No schema, target URL, or credentials: migration tests own a memory client. */
export const createMigrationDatabase = async (): Promise<DatabaseFixture> => {
    const client = createClient({ url: ':memory:' });

    try {
        await client.execute('PRAGMA foreign_keys = ON');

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

/** Synthetic legacy installation: the reviewed initial schema, without a ledger. */
export const installLegacySchema = async (
    fixture: DatabaseFixture,
): Promise<void> => {
    await fixture.client.migrate(baselineMigration().sql);
};

/** Mirrors README SQL, only after a fixture's exact baseline has been established. */
export const recordReviewedBaseline = async (
    fixture: DatabaseFixture,
): Promise<void> => {
    const baseline = baselineMigration();

    await fixture.client.batch(
        [
            'CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)',
            {
                sql: 'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
                args: [baseline.hash, baseline.folderMillis],
            },
        ],
        'write',
    );
};

export const readDatabaseSchema = async (fixture: DatabaseFixture) =>
    (
        await fixture.client.execute(
            "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name <> '__drizzle_migrations' AND tbl_name <> '__drizzle_migrations' ORDER BY type, name",
        )
    ).rows;

/** Compare structure, not equivalent CREATE TABLE quoting/clause ordering. */
export const readSchemaStructure = async (fixture: DatabaseFixture) => {
    const objects = await readDatabaseSchema(fixture);
    const tables = await Promise.all(
        objects
            .filter((object) => object.type === 'table')
            .map(async (table) => {
                const name = String(table.name).replaceAll('"', '""');
                const columns = await fixture.client.execute(
                    `PRAGMA table_xinfo("${name}")`,
                );
                const foreignKeys = await fixture.client.execute(
                    `PRAGMA foreign_key_list("${name}")`,
                );

                return {
                    name: table.name,
                    columns: columns.rows.map((row) => ({
                        name: row.name,
                        type: row.type,
                        notNull: row.notnull,
                        default: row.dflt_value,
                        primaryKey: row.pk,
                        hidden: row.hidden,
                    })),
                    foreignKeys: foreignKeys.rows
                        .map((row) => ({
                            table: row.table,
                            from: row.from,
                            to: row.to,
                            onUpdate: row.on_update,
                            onDelete: row.on_delete,
                            match: row.match,
                        }))
                        .sort((first, second) =>
                            String(first.from).localeCompare(
                                String(second.from),
                            ),
                        ),
                };
            }),
    );

    return {
        tables,
        otherObjects: objects.filter((object) => object.type !== 'table'),
    };
};

export const readFixtureRows = async (fixture: DatabaseFixture) => {
    const tables = [
        'account',
        'session',
        'user',
        'verificationToken',
        'matches',
        'predictions',
        'tournament_participant',
        'tournament',
    ];

    return Promise.all(
        tables.map(async (table) => ({
            table,
            rows: (
                await fixture.client.execute(
                    `SELECT * FROM "${table}" ORDER BY rowid`,
                )
            ).rows,
        })),
    );
};
