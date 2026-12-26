import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/libsql/migrator';
import {
    generateSQLiteDrizzleJson,
    generateSQLiteMigration,
    type DrizzleSQLiteSnapshotJSON,
} from 'drizzle-kit/api';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as schema from '../../../db/schema';
import journal from '../../../drizzle/meta/_journal.json';
import latestSnapshot from '../../../drizzle/meta/0003_snapshot.json';
import { createTestDatabase } from '../../support/database';
import { seedFixture } from '../../support/fixtures';
import {
    baselineMigration,
    createMigrationDatabase,
    installLegacySchema,
    migrationsFolder,
    readDatabaseSchema,
    readFixtureRows,
    readSchemaStructure,
    recordReviewedBaseline,
} from '../../support/migrations';
import type { DatabaseFixture } from '../../support/database.types';

const seedLegacyRecords = async (fixture: DatabaseFixture): Promise<void> => {
    await seedFixture(fixture.db, true);
    await fixture.client.batch([
        {
            sql: 'INSERT INTO account (userId, type, provider, providerAccountId) VALUES (?, ?, ?, ?)',
            args: ['alice', 'oauth', 'google', 'fixture-account'],
        },
        {
            sql: 'INSERT INTO session (sessionToken, userId, expires) VALUES (?, ?, ?)',
            args: ['dummy-session-token', 'alice', 1893456000000],
        },
        {
            sql: 'INSERT INTO verificationToken (identifier, token, expires) VALUES (?, ?, ?)',
            args: ['fixture', 'dummy-verification-token', 1893456000000],
        },
    ]);
};

describe('local-only committed migration history', () => {
    test('the reviewed baseline ledger metadata is immutable', () => {
        expect(baselineMigration().hash).toBe(
            '79b3a2232e82316d9f47261de38b6d4356f26712e2f651aa6fd54722c81fcc7e',
        );
        expect(baselineMigration().folderMillis).toBe(1797887746808);
    });

    test('empty installation matches the source schema and can be repeated', async () => {
        const fixture = await createMigrationDatabase();
        const source = await createTestDatabase();

        try {
            await migrate(fixture.db, { migrationsFolder });

            expect(await readSchemaStructure(fixture)).toEqual(
                await readSchemaStructure(source),
            );

            const applied = await fixture.client.execute(
                'SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at',
            );

            expect(applied.rows).toHaveLength(journal.entries.length);

            await migrate(fixture.db, { migrationsFolder });

            expect(
                (
                    await fixture.client.execute(
                        'SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at',
                    )
                ).rows,
            ).toEqual(applied.rows);
            expect(
                (
                    await fixture.client.execute('PRAGMA integrity_check')
                ).rows.map((row) => row.integrity_check),
            ).toEqual(['ok']);
            expect(
                (await fixture.client.execute('PRAGMA foreign_key_check')).rows,
            ).toHaveLength(0);
        } finally {
            fixture.close();
            source.close();
        }
    });

    test('reviewed legacy adoption and upgrade preserve every representative row', async () => {
        const fixture = await createMigrationDatabase();

        try {
            await installLegacySchema(fixture);
            await seedLegacyRecords(fixture);

            const before = await readFixtureRows(fixture);
            const baseline = baselineMigration();

            expect(
                (
                    await fixture.client.execute(
                        'PRAGMA table_info(predictions)',
                    )
                ).rows.find((column) => column.name === 'createdAt')
                    ?.dflt_value,
            ).toBe("'2026-06-11T18:28:45.867Z'");

            await recordReviewedBaseline(fixture);

            expect(
                (
                    await fixture.client.execute(
                        'SELECT hash, created_at FROM __drizzle_migrations',
                    )
                ).rows.map((row) => ({
                    hash: row.hash,
                    created_at: row.created_at,
                })),
            ).toEqual([
                { hash: baseline.hash, created_at: baseline.folderMillis },
            ]);

            await migrate(fixture.db, { migrationsFolder });

            expect(await readFixtureRows(fixture)).toEqual(
                before.map((table) => ({
                    ...table,
                    rows:
                        table.table === 'tournament'
                            ? table.rows.map((row) => ({
                                  ...row,
                                  joining_mode: 'open',
                              }))
                            : table.table === 'matches'
                              ? table.rows.map((row) => ({
                                    ...row,
                                    starts_at: null,
                                }))
                              : table.rows,
                })),
            );
            expect(
                (await fixture.client.execute('PRAGMA foreign_key_check')).rows,
            ).toHaveLength(0);
            expect(
                (
                    await fixture.client.execute('PRAGMA integrity_check')
                ).rows.map((row) => row.integrity_check),
            ).toEqual(['ok']);
            expect(
                (
                    await fixture.client.execute(
                        'SELECT * FROM __drizzle_migrations',
                    )
                ).rows,
            ).toHaveLength(journal.entries.length);
        } finally {
            fixture.close();
        }
    });

    test('unadopted populated schemas are not silently stamped or recreated', async () => {
        const fixture = await createMigrationDatabase();

        try {
            await installLegacySchema(fixture);
            await seedLegacyRecords(fixture);

            const before = await readFixtureRows(fixture);

            await expect(
                migrate(fixture.db, { migrationsFolder }),
            ).rejects.toThrow();

            expect(await readFixtureRows(fixture)).toEqual(before);
            expect(
                (
                    await fixture.client.execute(
                        'SELECT * FROM __drizzle_migrations',
                    )
                ).rows,
            ).toHaveLength(0);
        } finally {
            fixture.close();
        }
    });

    test('omitted prediction timestamps use insertion-time ISO UTC, not the baseline literal', async () => {
        const fixture = await createMigrationDatabase();

        try {
            await migrate(fixture.db, { migrationsFolder });
            await seedLegacyRecords(fixture);

            const before = Date.now();

            // Raw SQL proves the database default, not Drizzle's insert fallback.
            await fixture.client.execute({
                sql: 'INSERT INTO predictions (id, userId, matchId, homeScore, awayScore) VALUES (?, ?, ?, ?, ?)',
                args: ['new-prediction', 'bob', 'match', 0, 0],
            });

            const after = Date.now();
            const rows = await fixture.db
                .select()
                .from(schema.predictions)
                .where(eq(schema.predictions.id, 'new-prediction'));
            const createdAt = rows[0]?.createdAt;

            expect(createdAt).toMatch(
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
            );
            expect(Date.parse(createdAt)).toBeGreaterThanOrEqual(before);
            expect(Date.parse(createdAt)).toBeLessThanOrEqual(after);
        } finally {
            fixture.close();
        }
    });

    test('migrated constraints and failed-write rollback preserve related data', async () => {
        const fixture = await createMigrationDatabase();

        try {
            await migrate(fixture.db, { migrationsFolder });
            await seedLegacyRecords(fixture);

            const before = await readFixtureRows(fixture);

            await expect(
                fixture.db.insert(schema.predictions).values({
                    id: 'orphan',
                    userId: 'missing',
                    matchId: 'match',
                    homeScore: 0,
                    awayScore: 0,
                }),
            ).rejects.toThrow();
            await expect(
                fixture.db.insert(schema.tournamentParticipant).values({
                    id: 'duplicate-participant',
                    userId: 'alice',
                    tournamentId: 'cup',
                }),
            ).rejects.toThrow();
            await expect(
                fixture.db.batch([
                    fixture.db
                        .update(schema.tournamentParticipant)
                        .set({ points: 999 })
                        .where(
                            eq(schema.tournamentParticipant.id, 'participant'),
                        ),
                    fixture.db.insert(schema.predictions).values({
                        id: 'duplicate',
                        userId: 'alice',
                        matchId: 'match',
                        homeScore: 0,
                        awayScore: 0,
                    }),
                ]),
            ).rejects.toThrow();

            expect(await readFixtureRows(fixture)).toEqual(before);
            expect(
                (await fixture.client.execute('PRAGMA foreign_keys')).rows[0]
                    ?.foreign_keys,
            ).toBe(1);
        } finally {
            fixture.close();
        }
    });

    test('a failed incremental migration rolls back schema/data and records no applied entry', async () => {
        const fixture = await createMigrationDatabase();
        const directory = await mkdtemp(
            join(
                existsSync('/tmp/opencode') ? '/tmp/opencode' : tmpdir(),
                'predictle-migration-failure-',
            ),
        );

        try {
            await migrate(fixture.db, { migrationsFolder });
            await seedLegacyRecords(fixture);

            const before = await readFixtureRows(fixture);
            const beforeSchema = await readDatabaseSchema(fixture);
            const latest = journal.entries.at(-1);

            if (!latest) {
                throw new Error('The migration history is empty.');
            }

            await cp(migrationsFolder, directory, { recursive: true });
            await mkdir(join(directory, 'meta'), { recursive: true });
            await writeFile(
                join(directory, '0002_failure.sql'),
                [
                    'CREATE TABLE migration_failure_probe (id text PRIMARY KEY);',
                    "UPDATE tournament_participant SET points = 999 WHERE id = 'participant';",
                    "INSERT INTO predictions (id, userId, matchId, homeScore, awayScore) VALUES ('duplicate', 'alice', 'match', 0, 0);",
                ].join('--> statement-breakpoint\n'),
            );
            await writeFile(
                join(directory, 'meta/_journal.json'),
                JSON.stringify({
                    ...journal,
                    entries: [
                        ...journal.entries,
                        {
                            idx: journal.entries.length,
                            version: latest.version,
                            when: latest.when + 1,
                            tag: '0002_failure',
                            breakpoints: true,
                        },
                    ],
                }),
            );

            await expect(
                migrate(fixture.db, { migrationsFolder: directory }),
            ).rejects.toThrow();

            expect(await readFixtureRows(fixture)).toEqual(before);
            expect(await readDatabaseSchema(fixture)).toEqual(beforeSchema);
            expect(
                (
                    await fixture.client.execute(
                        'SELECT * FROM __drizzle_migrations',
                    )
                ).rows,
            ).toHaveLength(journal.entries.length);
            expect(
                (await fixture.client.execute('PRAGMA foreign_keys')).rows[0]
                    ?.foreign_keys,
            ).toBe(1);
        } finally {
            fixture.close();
            await rm(directory, { recursive: true, force: true });
        }
    });

    test('latest history matches source schema and generation is deterministic', async () => {
        const committed = {
            ...latestSnapshot,
            version: '6',
            dialect: 'sqlite',
        } satisfies DrizzleSQLiteSnapshotJSON;
        const first = await generateSQLiteDrizzleJson(schema);
        const second = await generateSQLiteDrizzleJson(schema);

        expect(await generateSQLiteMigration(committed, first)).toEqual([]);
        expect(await generateSQLiteMigration(first, second)).toEqual([]);
        expect(first.tables).toEqual(second.tables);
    });

    test('0002 is additive and mode/invitation constraints work after a fresh install', async () => {
        const sql = await readFile(
            join(migrationsFolder, '0002_tournament_invitations.sql'),
            'utf8',
        );

        expect(sql).not.toMatch(
            /DROP\s+TABLE|foreign_keys\s*=\s*OFF|__new_tournament|INSERT\s+INTO\s+.*SELECT|CREATE\s+UNIQUE\s+INDEX\s+`tournament_slug_unique`/i,
        );
        const fixture = await createMigrationDatabase();

        try {
            await migrate(fixture.db, { migrationsFolder });
            await seedLegacyRecords(fixture);
            expect(
                (
                    await fixture.client.execute(
                        'SELECT joining_mode FROM tournament',
                    )
                ).rows[0]?.joining_mode,
            ).toBe('open');
            await expect(
                fixture.client.execute(
                    "UPDATE tournament SET joining_mode = 'invalid'",
                ),
            ).rejects.toThrow();
            await expect(
                fixture.client.execute(
                    'UPDATE tournament SET joining_mode = NULL',
                ),
            ).rejects.toThrow();
            await fixture.client.execute(
                "UPDATE tournament SET joining_mode = 'invite-only'",
            );
            await fixture.db.insert(schema.tournamentInvite).values({
                tournamentId: 'cup',
                token: 'a'.repeat(64),
                issuedAt: 1,
                expiresAt: 2,
            });
            await expect(
                fixture.db.insert(schema.tournamentInvite).values({
                    tournamentId: 'cup',
                    token: 'b'.repeat(64),
                    issuedAt: 1,
                    expiresAt: 2,
                }),
            ).rejects.toThrow();
            await expect(
                fixture.db.insert(schema.tournamentInvite).values({
                    tournamentId: 'missing',
                    token: 'b'.repeat(64),
                    issuedAt: 1,
                    expiresAt: 2,
                }),
            ).rejects.toThrow();
            await fixture.client.execute('DELETE FROM tournament_invite');
            await expect(
                fixture.db.insert(schema.tournamentInvite).values({
                    tournamentId: 'cup',
                    token: 'a'.repeat(64),
                    issuedAt: 2,
                    expiresAt: 2,
                }),
            ).rejects.toThrow();
            expect(
                (await fixture.client.execute('PRAGMA foreign_key_check')).rows,
            ).toHaveLength(0);
        } finally {
            fixture.close();
        }
    });

    test('0001 to latest upgrade preserves every old value and relationship', async () => {
        const fixture = await createMigrationDatabase();
        const directory = await mkdtemp(
            join('/tmp/opencode', 'predictle-current-upgrade-'),
        );

        try {
            await cp(migrationsFolder, directory, { recursive: true });
            await writeFile(
                join(directory, 'meta/_journal.json'),
                JSON.stringify({
                    ...journal,
                    entries: journal.entries.slice(0, 2),
                }),
            );
            await migrate(fixture.db, { migrationsFolder: directory });
            await seedLegacyRecords(fixture);
            const before = await readFixtureRows(fixture);

            await migrate(fixture.db, { migrationsFolder });
            expect(await readFixtureRows(fixture)).toEqual(
                before.map((table) => ({
                    ...table,
                    rows:
                        table.table === 'tournament'
                            ? table.rows.map((row) => ({
                                  ...row,
                                  joining_mode: 'open',
                              }))
                            : table.table === 'matches'
                              ? table.rows.map((row) => ({
                                    ...row,
                                    starts_at: null,
                                }))
                              : table.rows,
                })),
            );
            await expect(
                fixture.client.execute(
                    "UPDATE tournament SET joining_mode = 'invalid'",
                ),
            ).rejects.toThrow();
            expect(
                (
                    await fixture.client.execute(
                        'SELECT * FROM tournament_invite',
                    )
                ).rows,
            ).toHaveLength(0);
            expect(
                (await fixture.client.execute('PRAGMA foreign_key_check')).rows,
            ).toHaveLength(0);
            expect(
                (await fixture.client.execute('PRAGMA integrity_check')).rows[0]
                    ?.integrity_check,
            ).toBe('ok');
            await migrate(fixture.db, { migrationsFolder });
            expect(
                (
                    await fixture.client.execute(
                        'SELECT * FROM __drizzle_migrations',
                    )
                ).rows,
            ).toHaveLength(journal.entries.length);
        } finally {
            fixture.close();
            await rm(directory, { recursive: true, force: true });
        }
    });
});
