import { afterEach, beforeEach, expect, test } from 'bun:test';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createMatchStartBackfill } from '@/features/matches/maintenance';
import { seedFixture } from '../../support/fixtures';
import { createTestDatabase } from '../../support/database';
import {
    createMigrationDatabase,
    installLegacySchema,
    migrationsFolder,
    readDatabaseSchema,
    readFixtureRows,
    recordReviewedBaseline,
} from '../../support/migrations';
import journal from '../../../drizzle/meta/_journal.json';

let fixture: Awaited<ReturnType<typeof createMigrationDatabase>>;

beforeEach(async () => {
    fixture = await createMigrationDatabase();
    await migrate(fixture.db, { migrationsFolder });
    await seedFixture(fixture.db, true);
    await fixture.client.execute(
        "INSERT INTO matches (id,externalId,homeTeam,awayTeam,date,time,tournamentId) VALUES ('winter','archived-winter','H','A','2026-01-15','20:00:00','cup')",
    );
});

afterEach(() => fixture?.close());

test('0003 has no table rebuild, FK disable or deletion', async () => {
    const sql = await readFile(
        join(migrationsFolder, '0003_match_start_instants.sql'),
        'utf8',
    );

    expect(sql).not.toMatch(
        /DROP\s+TABLE|DELETE\s+FROM|foreign_keys\s*=\s*OFF|__new_matches/i,
    );
});

test('lost commit acknowledgement reports uncertainty and permits verified idempotent reconciliation', async () => {
    const backfill = createMatchStartBackfill(fixture.client);

    const plan = await backfill.preview();

    const originalBatch = fixture.client.batch.bind(fixture.client);

    fixture.client.batch = async (statements, mode) => {
        const result = await originalBatch(statements, mode);

        if (mode === 'write') {
            throw new Error('synthetic-lost-acknowledgement');
        }

        return result;
    };

    try {
        await expect(backfill.apply(plan)).rejects.toThrow(
            'Verify target state before retrying',
        );
    } finally {
        fixture.client.batch = originalBatch;
    }

    expect(await backfill.preview()).toHaveLength(2);
    expect(await backfill.apply(plan)).toEqual({ matched: 2, updated: 0 });
});

test('UTC backfill preserves all legacy values/relationships and repeats without writes', async () => {
    const backfill = createMatchStartBackfill(fixture.client);
    const before = await readFixtureRows(fixture);
    const plan = await backfill.preview();

    expect(plan.map((row) => [row.source.id, row.startsAt])).toEqual([
        ['match', Date.parse('2026-07-15T18:00:00Z')],
        ['winter', Date.parse('2026-01-15T19:00:00Z')],
    ]);
    expect(await backfill.apply(plan)).toEqual({ matched: 2, updated: 2 });
    expect(await backfill.apply(plan)).toEqual({ matched: 2, updated: 0 });
    expect(await backfill.apply(await backfill.preview())).toEqual({
        matched: 2,
        updated: 0,
    });
    expect(await readFixtureRows(fixture)).toEqual(
        before.map((table) => ({
            ...table,
            rows:
                table.table === 'matches'
                    ? table.rows.map((row) => ({
                          ...row,
                          starts_at:
                              plan.find((entry) => entry.source.id === row.id)
                                  ?.startsAt ?? null,
                      }))
                    : table.rows,
        })),
    );
    expect(
        (await fixture.client.execute('SELECT name FROM sqlite_temp_master'))
            .rows,
    ).toEqual([]);
});

test.each(['2026-03-29', '2026-10-25'])(
    'backfill refuses exceptional local input %s without writing earlier rows',
    async (date) => {
        const backfill = createMatchStartBackfill(fixture.client);
        const plan = await backfill.preview();

        await fixture.client.execute({
            sql: "UPDATE matches SET date = ?, time = '02:30:00' WHERE id = 'winter'",
            args: [date],
        });
        const before = await readFixtureRows(fixture);

        await expect(backfill.preview()).rejects.toThrow();
        await expect(
            backfill.apply(
                plan.map((entry) =>
                    entry.source.id === 'winter'
                        ? {
                              ...entry,
                              source: {
                                  ...entry.source,
                                  date,
                                  time: '02:30:00',
                              },
                          }
                        : entry,
                ),
            ),
        ).rejects.toThrow();
        expect(await readFixtureRows(fixture)).toEqual(before);
    },
);

test.each([
    'changed',
    'added',
    'deleted',
    'conflicting',
    'duplicate',
    'target',
])('a %s plan/source cannot partially commit', async (change) => {
    const backfill = createMatchStartBackfill(fixture.client);
    const original = await backfill.preview();
    let plan = original;

    if (change === 'changed') {
        await fixture.client.execute(
            "UPDATE matches SET homeTeam = 'Changed' WHERE id = 'winter'",
        );
    } else if (change === 'added') {
        await fixture.client.execute(
            "INSERT INTO matches (id,homeTeam,awayTeam,date,time) VALUES ('new','H','A','2026-01-15','20:00:00')",
        );
    } else if (change === 'deleted') {
        await fixture.client.execute("DELETE FROM matches WHERE id = 'winter'");
    } else if (change === 'conflicting') {
        await fixture.client.execute(
            "UPDATE matches SET starts_at = 1 WHERE id = 'winter'",
        );
        await expect(backfill.preview()).rejects.toThrow('conflicts');
    } else if (change === 'duplicate') {
        plan = [...original, original[0]];
    } else {
        plan = original.map((entry) => ({
            ...entry,
            startsAt: entry.startsAt + 1,
        }));
    }

    const before = await readFixtureRows(fixture);

    await expect(backfill.apply(plan)).rejects.toThrow();
    expect(await readFixtureRows(fixture)).toEqual(before);
    expect(
        (await fixture.client.execute('SELECT name FROM sqlite_temp_master'))
            .rows,
    ).toEqual([]);
});

test.each(['late-write', 'prediction-trigger', 'match-trigger'])(
    'a %s fault rolls back every earlier start and collateral write',
    async (fault) => {
        const backfill = createMatchStartBackfill(fixture.client);
        const plan = await backfill.preview();

        if (fault === 'late-write') {
            await fixture.client.execute(
                "CREATE TRIGGER fail_late BEFORE UPDATE OF starts_at ON matches WHEN OLD.id = 'winter' BEGIN SELECT RAISE(ABORT, 'private-late-write'); END",
            );
        } else if (fault === 'prediction-trigger') {
            await fixture.client.execute(
                'CREATE TRIGGER corrupt_prediction AFTER UPDATE OF starts_at ON matches BEGIN UPDATE predictions SET homeScore = 99; END',
            );
        } else {
            await fixture.client.execute(
                "CREATE TRIGGER corrupt_match AFTER UPDATE OF starts_at ON matches BEGIN UPDATE matches SET homeTeam = 'corrupted' WHERE id = NEW.id; END",
            );
        }

        const before = await readFixtureRows(fixture);

        await expect(backfill.apply(plan)).rejects.toThrow(
            'Unable to confirm match start backfill',
        );
        expect(await readFixtureRows(fixture)).toEqual(before);
        expect(
            (
                await fixture.client.execute(
                    'SELECT name FROM sqlite_temp_master',
                )
            ).rows,
        ).toEqual([]);
    },
);

test.each(['source', 'migrated'])(
    '%s schema enforces null defaults, optional external IDs and paired integer results',
    async (kind) => {
        const database =
            kind === 'source' ? await createTestDatabase() : fixture;

        try {
            await database.client.execute(
                "INSERT INTO matches (id,homeTeam,awayTeam,date,time) VALUES ('manual-one','H','A','2026-07-15','20:00:00'), ('manual-two','H','A','2026-07-15','20:00:00')",
            );
            expect(
                (
                    await database.client.execute(
                        "SELECT externalId, homeScore, awayScore, starts_at FROM matches WHERE id = 'manual-one'",
                    )
                ).rows[0],
            ).toMatchObject({
                externalId: null,
                homeScore: null,
                awayScore: null,
                starts_at: null,
            });

            for (const assignment of [
                'homeScore = 1',
                'homeScore = -1, awayScore = 0',
                'homeScore = 1.5, awayScore = 0',
                'starts_at = 1.5',
                'starts_at = 8640000000000001',
            ]) {
                await expect(
                    database.client.execute(
                        `UPDATE matches SET ${assignment} WHERE id = 'manual-one'`,
                    ),
                ).rejects.toThrow();
            }

            await database.client.execute(
                "UPDATE matches SET homeScore = 0, awayScore = 0 WHERE id = 'manual-one'",
            );
            expect(
                (
                    await database.client.execute(
                        "SELECT homeScore, awayScore FROM matches WHERE id = 'manual-one'",
                    )
                ).rows[0],
            ).toMatchObject({ homeScore: 0, awayScore: 0 });
        } finally {
            if (database !== fixture) {
                database.close();
            }
        }
    },
);

test('current 0002 upgrades and backfills without losing invitation or match data', async () => {
    const previous = await createMigrationDatabase();
    const directory = await mkdtemp(
        join('/tmp/opencode', 'predictle-stage6-upgrade-'),
    );

    try {
        await cp(migrationsFolder, directory, { recursive: true });
        await writeFile(
            join(directory, 'meta/_journal.json'),
            JSON.stringify({
                ...journal,
                entries: journal.entries.slice(0, 3),
            }),
        );
        await migrate(previous.db, { migrationsFolder: directory });
        await seedFixture(previous.db, true);
        await previous.client.execute(
            "INSERT INTO tournament_invite VALUES ('cup','synthetic-token',1,2)",
        );
        const before = await readFixtureRows(previous);
        const invitationBefore = (
            await previous.client.execute('SELECT * FROM tournament_invite')
        ).rows;

        await migrate(previous.db, { migrationsFolder });
        const backfill = createMatchStartBackfill(previous.client);

        await backfill.apply(await backfill.preview());
        expect(await readFixtureRows(previous)).toEqual(
            before.map((table) => ({
                ...table,
                rows:
                    table.table === 'matches'
                        ? table.rows.map((row) => ({
                              ...row,
                              starts_at: Date.parse('2026-07-15T18:00:00Z'),
                          }))
                        : table.rows,
            })),
        );
        expect(
            (await previous.client.execute('SELECT * FROM tournament_invite'))
                .rows,
        ).toEqual(invitationBefore);
        expect(
            (await previous.client.execute('PRAGMA foreign_key_check')).rows,
        ).toEqual([]);
    } finally {
        previous.close();
        await rm(directory, { recursive: true, force: true });
    }
});

test('malformed legacy score pairs abort schema migration without coercion or ledger advancement', async () => {
    const legacy = await createMigrationDatabase();

    try {
        await installLegacySchema(legacy);
        await seedFixture(legacy.db, true);
        await legacy.client.execute(
            "UPDATE matches SET homeScore = NULL WHERE id = 'match'",
        );
        await recordReviewedBaseline(legacy);
        const before = await readFixtureRows(legacy);
        const schemaBefore = await readDatabaseSchema(legacy);
        const ledgerBefore = (
            await legacy.client.execute('SELECT * FROM __drizzle_migrations')
        ).rows;

        await expect(
            migrate(legacy.db, { migrationsFolder }),
        ).rejects.toThrow();
        expect(await readFixtureRows(legacy)).toEqual(before);
        expect(await readDatabaseSchema(legacy)).toEqual(schemaBefore);
        expect(
            (await legacy.client.execute('SELECT * FROM __drizzle_migrations'))
                .rows,
        ).toEqual(ledgerBefore);
    } finally {
        legacy.close();
    }
});
