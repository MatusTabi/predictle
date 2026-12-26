import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import { matches, predictions, tournamentParticipant } from '../../db/schema';
import { createServerFixture } from '../support/server-fixture';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

beforeEach(async () => {
    fixture = await createServerFixture();
    await fixture.asUser('bob').tournaments.joinTournament('cup');
});

afterEach(() => {
    fixture?.close();
});

const payload = { matchId: 'match', homeScore: 4, awayScore: 2 };

const participant = async (userId: string, tournamentId: string) => {
    const [row] = await fixture.db
        .select()
        .from(tournamentParticipant)
        .where(
            and(
                eq(tournamentParticipant.userId, userId),
                eq(tournamentParticipant.tournamentId, tournamentId),
            ),
        );

    return row;
};

describe('prediction persistence, identity and tournament isolation', () => {
    test('first submission and edit before kickoff use the session user and scoped count', async () => {
        const viewer = fixture.asUser('bob');
        const otherCount = (await participant('bob', 'other')).totalPredictions;

        await viewer.predictions.submitPrediction({
            ...payload,
            userId: 'alice',
        });
        await viewer.predictions.submitPrediction({ ...payload, homeScore: 5 });

        const own = await viewer.matches.getMatchById('match');
        const alice = await fixture
            .asUser('alice')
            .matches.getMatchById('match');

        expect(own?.userPrediction).toEqual({ homeScore: 5, awayScore: 2 });
        expect(alice?.userPrediction).toEqual({ homeScore: 2, awayScore: 1 });
        expect((await participant('bob', 'cup')).totalPredictions).toBe(1);
        expect((await participant('bob', 'other')).totalPredictions).toBe(
            otherCount,
        );
        expect(
            await fixture.db
                .select()
                .from(predictions)
                .where(eq(predictions.userId, 'bob')),
        ).toHaveLength(1);
    });

    test('editing an existing prediction does not increment counts', async () => {
        const viewer = fixture.asUser('alice');

        await viewer.predictions.submitPrediction(payload);

        expect((await participant('alice', 'cup')).totalPredictions).toBe(1);
        expect(
            (await viewer.matches.getMatchById('match'))?.userPrediction,
        ).toEqual({ homeScore: 4, awayScore: 2 });
    });

    test.each(['alice', 'bob'])(
        'at and after exact kickoff %s cannot submit/edit',
        async (userId) => {
            fixture.clock.advance(1);
            const viewer = fixture.asUser(userId);
            const before = await fixture.snapshot();

            await expect(
                viewer.predictions.submitPrediction(payload),
            ).rejects.toThrow('already started');
            fixture.clock.advance(1);
            await expect(
                viewer.predictions.submitPrediction(payload),
            ).rejects.toThrow('already started');
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test('unbackfilled canonical kickoff closes submission without changing records', async () => {
        await fixture.db
            .update(matches)
            .set({ startsAt: null, time: 'not-a-time' })
            .where(eq(matches.id, 'match'));
        const before = await fixture.snapshot();

        await expect(
            fixture.asUser('bob').predictions.submitPrediction(payload),
        ).rejects.toThrow('unavailable');
        expect(await fixture.snapshot()).toEqual(before);
    });
});

describe('pre-serialization disclosure', () => {
    test('before kickoff another user receives no hidden score or prediction-owner identity', async () => {
        const days = await fixture
            .asUser('bob')
            .matches.getTournamentMatchesWithPredictions('cup', '2026-07-15');
        const serialized = JSON.stringify(days);

        expect(days[0].matches[0].predictionsVisible).toBe(false);
        expect(days[0].matches[0].predictions).toEqual([]);
        expect(serialized).not.toContain('alice');
        expect(serialized).not.toContain('Alice');
        expect(serialized).not.toContain('outsider');
        expect(
            (await fixture.asUser('bob').matches.getMatchById('match'))
                ?.userPrediction,
        ).toBeUndefined();
    });

    test('participants can read their own prediction before kickoff, not other predictions', async () => {
        await fixture.asUser('bob').predictions.submitPrediction(payload);
        const days = await fixture
            .asUser('bob')
            .matches.getTournamentMatchesWithPredictions('cup', '2026-07-15');

        expect(days[0].matches[0].predictions).toEqual([
            { userId: 'bob', userName: 'Bob', homeScore: 4, awayScore: 2 },
        ]);
        expect(JSON.stringify(days)).not.toContain('Alice');
    });

    test('at kickoff current members can see predictions; nonmembers are still excluded', async () => {
        fixture.clock.advance(1);
        const days = await fixture
            .asUser('bob')
            .matches.getTournamentMatchesWithPredictions('cup', '2026-07-15');

        expect(days[0].matches[0].predictionsVisible).toBe(true);
        expect(days[0].matches[0].predictions).toEqual([
            { userId: 'alice', userName: 'Alice', homeScore: 2, awayScore: 1 },
        ]);
        expect(JSON.stringify(days)).not.toContain('Hidden Outsider');
        expect(
            (await fixture.asUser('bob').matches.getMatchById('match'))
                ?.hasStarted,
        ).toBe(true);
    });

    test('legacy timestamps cannot change canonical disclosure or day filtering', async () => {
        await fixture.db
            .update(matches)
            .set({ date: '2026-02-30' })
            .where(eq(matches.id, 'match'));
        fixture.clock.advance(10_000);

        // Neither malformed source field is an authority once the instant exists.
        await fixture.db
            .update(matches)
            .set({ date: '2026-07-15', time: 'bad' })
            .where(eq(matches.id, 'match'));
        const days = await fixture
            .asUser('bob')
            .matches.getTournamentMatchesWithPredictions('cup', '2026-07-15');

        expect(days[0].matches[0].date).toBe('2026-07-15');
        expect(days[0].matches[0].startTime).toBe('20:00:00');
        expect(days[0].matches[0].predictionsVisible).toBe(true);
        expect(days[0].matches[0].predictions).toEqual([
            { userId: 'alice', userName: 'Alice', homeScore: 2, awayScore: 1 },
        ]);
    });

    test('participant lists and personalized tournament data are scoped to the verified viewer', async () => {
        const alice = fixture.asUser('alice');
        const members =
            await alice.tournaments.getTournamentParticipants('cup');
        const active = await alice.tournaments.getActiveTournaments();

        expect(members.map((member) => member.userId).sort()).toEqual([
            'alice',
            'bob',
        ]);
        expect(active.map((cup) => cup.id)).toEqual(['cup']);
        expect(
            (
                await alice.matches.getTournamentMatchesByDate(
                    'cup',
                    '2026-07-15',
                )
            )[0].userPrediction,
        ).toEqual({ homeScore: 2, awayScore: 1 });
    });
});
