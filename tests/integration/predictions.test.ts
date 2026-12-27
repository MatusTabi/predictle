import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { predictions } from '@/features/predictions/schema';
import { matches } from '@/features/matches/schema';
import { tournamentParticipant } from '@/features/tournaments/schema';
import { createPredictionFixture } from '@/features/predictions/testing';
import { predictions as legacyPredictionTable } from '@/db/schema/prediction';
import { submitPredictionV1Schema } from '@/backend/predictions/contracts/v1';
import { createServerFixture } from '../support/server-fixture';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

const input = {
    tournamentId: 'cup',
    matchId: 'match',
    homeScore: 0,
    awayScore: 0,
};

beforeEach(async () => {
    fixture = await createServerFixture();
    await fixture.asUser('bob').tournaments.joinTournament('cup');
});

afterEach(() => fixture?.close());

const ownRows = () =>
    fixture.db.select().from(predictions).where(eq(predictions.userId, 'bob'));

const participant = async () =>
    (
        await fixture.db
            .select()
            .from(tournamentParticipant)
            .where(
                and(
                    eq(tournamentParticipant.userId, 'bob'),
                    eq(tournamentParticipant.tournamentId, 'cup'),
                ),
            )
    )[0];

const withPreflight = (
    getMatch: Parameters<typeof createPredictionFixture>[0]['getMatch'],
    now = fixture.clock.now,
) => {
    const viewer = fixture.asUser('bob');

    return createPredictionFixture({
        db: fixture.db,
        getUserId: async () => 'bob',
        requireParticipant: viewer.tournaments.requireParticipant,
        getMatch,
        getMatches: async () => [],
        now,
    });
};

describe('atomic prediction persistence', () => {
    test('overlapping first saves and repeated edits retain one row/count and creation identity', async () => {
        const viewer = fixture.asUser('bob').predictions;

        await Promise.all([
            viewer.submitPredictionV2(input),
            viewer.submitPredictionV2({ ...input, homeScore: 1 }),
        ]);
        const [first] = await ownRows();

        await viewer.submitPredictionV2({ ...input, homeScore: 2 });
        await viewer.submitPredictionV2({ ...input, homeScore: 2 });
        const [edited] = await ownRows();

        expect(await ownRows()).toHaveLength(1);
        expect(edited).toEqual({ ...first, homeScore: 2, awayScore: 0 });
        expect((await participant()).totalPredictions).toBe(1);
    });

    test('recounts only the saving participant/tournament, including a null prior count', async () => {
        const ownId = (await participant()).id;

        await fixture.db
            .update(tournamentParticipant)
            .set({ totalPredictions: null })
            .where(eq(tournamentParticipant.id, 'bob-other'));
        await fixture.db
            .update(tournamentParticipant)
            .set({ totalPredictions: null })
            .where(eq(tournamentParticipant.id, ownId));
        const before = await fixture.snapshot();

        await fixture.asUser('bob').predictions.submitPredictionV2(input);
        const after = await fixture.snapshot();

        expect((await participant()).totalPredictions).toBe(1);
        expect(after.participants).toEqual(
            before.participants.map((row) =>
                row.id === ownId ? { ...row, totalPredictions: 1 } : row,
            ),
        );
    });

    test('different matches count once each without changing points or award statistics', async () => {
        await fixture.db.insert(matches).values({
            id: 'second-match',
            tournamentId: 'cup',
            homeTeam: 'Second Home',
            awayTeam: 'Second Away',
            date: '2026-07-15',
            time: '20:00:00',
            startsAt: Date.parse('2026-07-15T18:00:00Z'),
        });
        const original = await participant();
        const viewer = fixture.asUser('bob').predictions;

        await viewer.submitPredictionV2(input);
        await viewer.submitPredictionV2({ ...input, matchId: 'second-match' });
        await viewer.submitPredictionV2(input);

        expect(await ownRows()).toHaveLength(2);
        expect(await participant()).toEqual({
            ...original,
            totalPredictions: 2,
        });
    });

    test.each([false, true])(
        'count failure rolls back the %s existing prediction and all statistics',
        async (existing) => {
            const viewer = fixture.asUser('bob').predictions;

            if (existing) {
                await viewer.submitPredictionV2(input);
            }

            const before = await fixture.snapshot();

            await fixture.client
                .execute(`CREATE TRIGGER reject_prediction_count BEFORE UPDATE OF totalPredictions ON tournament_participant
            BEGIN SELECT RAISE(ABORT, 'synthetic count failure'); END`);

            const result = await viewer
                .boundary()
                .submit({ ...input, homeScore: 5 });

            expect(result.ok).toBe(false);
            expect(JSON.stringify(result)).not.toContain(
                'synthetic count failure',
            );
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test.each(['start', 'result', 'membership', 'tournament'])(
        'SQL rejects changed %s after successful preflight without recounting',
        async (change) => {
            const viewer = fixture.asUser('bob');
            let before: Awaited<ReturnType<typeof fixture.snapshot>>;

            const operations = withPreflight(async (id) => {
                const match = await viewer.matches.getPredictionMatch(id);

                if (change === 'start') {
                    await fixture.db
                        .update(matches)
                        .set({ startsAt: fixture.clock.now().getTime() })
                        .where(eq(matches.id, id));
                } else if (change === 'result') {
                    await fixture.db
                        .update(matches)
                        .set({ homeScore: 0, awayScore: 0 })
                        .where(eq(matches.id, id));
                } else if (change === 'membership') {
                    await fixture.db
                        .delete(tournamentParticipant)
                        .where(
                            eq(
                                tournamentParticipant.id,
                                (await participant()).id,
                            ),
                        );
                } else {
                    await fixture.db
                        .update(matches)
                        .set({ tournamentId: 'other' })
                        .where(eq(matches.id, id));
                }

                before = await fixture.snapshot();

                return match;
            });

            await expect(
                operations.submitPredictionV2(input),
            ).rejects.toThrow();
            expect(await fixture.snapshot()).toEqual(before!);
        },
    );

    test('time is checked after awaited preflight and an invalid clock fails closed', async () => {
        const viewer = fixture.asUser('bob');
        const before = await fixture.snapshot();

        const late = withPreflight(async (id) => {
            const match = await viewer.matches.getPredictionMatch(id);

            fixture.clock.advance(1);

            return match;
        });

        await expect(late.submitPredictionV2(input)).rejects.toThrow(
            'already started',
        );

        const invalid = withPreflight(
            viewer.matches.getPredictionMatch,
            () => new Date(NaN),
        );

        await expect(invalid.submitPredictionV2(input)).rejects.toThrow(
            'unavailable',
        );
        expect(await fixture.snapshot()).toEqual(before);
    });
});

describe('prediction v2 server boundary', () => {
    test('legacy schema and strict v1 input remain bridges to the same owner', () => {
        expect(legacyPredictionTable).toBe(predictions);
        expect(
            submitPredictionV1Schema.parse({
                matchId: 'match',
                homeScore: 0,
                awayScore: 0,
            }),
        ).toEqual({ matchId: 'match', homeScore: 0, awayScore: 0 });
        expect(submitPredictionV1Schema.safeParse({ ...input }).success).toBe(
            false,
        );
    });
    test.each([null, 'outsider'])(
        'viewer %s cannot submit or read predictions',
        async (viewerId) => {
            const viewer = fixture.asUser(viewerId).predictions.boundary();
            const before = await fixture.snapshot();

            expect((await viewer.submit(input)).ok).toBe(false);
            expect(
                (
                    await viewer.getDay({
                        tournamentId: 'cup',
                        date: '2026-07-15',
                    })
                ).ok,
            ).toBe(false);
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test('strict validation, cross-tournament and orphan IDs leave persistence unchanged', async () => {
        const viewer = fixture.asUser('bob').predictions.boundary();
        const before = await fixture.snapshot();

        for (const payload of [
            { ...input, userId: 'alice' },
            { ...input, homeScore: -1 },
            { ...input, matchId: 'other-match' },
            { ...input, matchId: 'orphan' },
        ]) {
            expect((await viewer.submit(payload)).ok).toBe(false);
        }

        const invalid = await viewer.submit({ ...input, awayScore: 0.5 });

        expect(invalid).toMatchObject({
            ok: false,
            code: 'validation',
            fieldErrors: { awayScore: expect.any(String) },
        });
        expect(await fixture.snapshot()).toEqual(before);
    });

    test('confirmed saves retain identity and warning when revalidation fails', async () => {
        const result = await fixture
            .asUser('bob')
            .predictions.boundary(() => {
                throw new Error('private refresh failure');
            })
            .submit(input);

        expect(result).toEqual({
            ok: true,
            data: { ...input, viewerId: 'bob' },
            refreshWarning: true,
        });
        expect((await participant()).totalPredictions).toBe(1);
    });

    test('day reads carry viewer/tournament identity, omit others and distinguish unavailable from empty', async () => {
        const viewer = fixture.asUser('bob').predictions.boundary();
        const day = await viewer.getDay({
            tournamentId: 'cup',
            date: '2026-07-15',
        });

        expect(day).toMatchObject({
            ok: true,
            data: { viewerId: 'bob', tournamentId: 'cup', date: '2026-07-15' },
        });
        expect(JSON.stringify(day)).not.toContain('Alice');

        if (day.ok) {
            expect(day.data.matches[0].userPrediction).toBeUndefined();
        }

        expect(
            await viewer.getDay({ tournamentId: 'cup', date: '2026-07-16' }),
        ).toMatchObject({ ok: true, data: { matches: [] } });
        await fixture.db
            .update(matches)
            .set({ startsAt: null })
            .where(eq(matches.id, 'match'));
        expect(
            await viewer.getDay({ tournamentId: 'cup', date: '2026-07-15' }),
        ).toMatchObject({ ok: false, code: 'unavailable' });
    });

    test.each([0, 1, 2])(
        'submission at kickoff offset %s preserves exact server boundary',
        async (advance) => {
            fixture.clock.advance(advance);
            const before = await fixture.snapshot();
            const result = await fixture
                .asUser('bob')
                .predictions.boundary()
                .submit(input);

            expect(result.ok).toBe(advance === 0);

            if (advance > 0) {
                expect(await fixture.snapshot()).toEqual(before);
            }
        },
    );
});
