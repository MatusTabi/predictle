import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import {
    matches,
    predictions,
    tournamentParticipant,
    users,
} from '../../db/schema';
import { createTestDatabase } from '../support/database';
import { seedFixture } from '../support/fixtures';

describe('disposable libSQL and checked-in schema, not migration verification', () => {
    test('persists deterministic records and relationships through Drizzle', async () => {
        const fixture = await createTestDatabase();

        try {
            await seedFixture(fixture.db);

            const rows = await fixture.db
                .select({
                    user: users.name,
                    match: matches.id,
                    createdAt: predictions.createdAt,
                })
                .from(predictions)
                .innerJoin(users, eq(predictions.userId, users.id))
                .innerJoin(matches, eq(predictions.matchId, matches.id));

            expect(rows).toEqual([
                {
                    user: 'Alice',
                    match: 'match',
                    createdAt: '2026-07-15T17:00:00.000Z',
                },
            ]);
            expect(
                (await fixture.client.execute('PRAGMA foreign_keys')).rows[0]
                    ?.foreign_keys,
            ).toBe(1);
        } finally {
            fixture.close();
        }

        expect(fixture.client.closed).toBe(true);
    });

    test('rejects orphan predictions with foreign keys enabled', async () => {
        const fixture = await createTestDatabase();

        try {
            await seedFixture(fixture.db);

            await expect(
                fixture.db.insert(predictions).values({
                    id: 'orphan',
                    userId: 'missing-user',
                    matchId: 'match',
                    homeScore: 0,
                    awayScore: 0,
                    createdAt: '2026-07-15T17:00:00.000Z',
                }),
            ).rejects.toThrow();
        } finally {
            fixture.close();
        }
    });

    test('enforces user/match and user/tournament uniqueness', async () => {
        const fixture = await createTestDatabase();

        try {
            await seedFixture(fixture.db);

            await expect(
                fixture.db.insert(predictions).values({
                    id: 'duplicate',
                    userId: 'alice',
                    matchId: 'match',
                    homeScore: 0,
                    awayScore: 0,
                    createdAt: '2026-07-15T17:30:00.000Z',
                }),
            ).rejects.toThrow();
            await expect(
                fixture.db.insert(tournamentParticipant).values({
                    id: 'duplicate-participant',
                    userId: 'alice',
                    tournamentId: 'cup',
                }),
            ).rejects.toThrow();
        } finally {
            fixture.close();
        }
    });

    test('rolls back a transactional batch when a constraint fails', async () => {
        const fixture = await createTestDatabase();

        try {
            await seedFixture(fixture.db);

            // libSQL interactive transactions detach a :memory: connection. Batch
            // retains the fixture connection and exercises real driver rollback.
            await expect(
                fixture.db.batch([
                    fixture.db
                        .update(tournamentParticipant)
                        .set({ points: 3 })
                        .where(eq(tournamentParticipant.id, 'participant')),
                    fixture.db.insert(predictions).values({
                        id: 'duplicate',
                        userId: 'alice',
                        matchId: 'match',
                        homeScore: 0,
                        awayScore: 0,
                        createdAt: '2026-07-15T17:30:00.000Z',
                    }),
                ]),
            ).rejects.toThrow();

            expect(
                (await fixture.db.select().from(tournamentParticipant))[0]
                    ?.points,
            ).toBe(0);
            expect(await fixture.db.select().from(predictions)).toHaveLength(1);
        } finally {
            fixture.close();
        }
    });

    test('independent clients never share rows, even with the same memory URL', async () => {
        const first = await createTestDatabase();
        let second: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

        try {
            second = await createTestDatabase();
            await seedFixture(first.db);

            expect(await first.db.select().from(users)).toHaveLength(2);
            expect(await second.db.select().from(users)).toHaveLength(0);
        } finally {
            first.close();
            second?.close();
        }
    });
});
