import { afterEach, beforeEach, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { matches } from '../../db/schema';
import { createServerFixture, form } from '../support/server-fixture';
import { createScoringRepository } from '../../backend/scoring/repository.factory';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

const result = {
    slug: 'fixture-cup',
    matchId: 'match',
    homeScore: '0',
    awayScore: '0',
};

beforeEach(async () => {
    fixture = await createServerFixture();
});

afterEach(() => fixture?.close());

test('existing scorer excludes unrecorded results and includes manually closed 0:0', async () => {
    const scorer = createScoringRepository(fixture.db);

    expect(await scorer.getScorablePredictions()).toEqual([]);
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);
    expect(await fixture.asUser('alice').matches.v2.end(result)).toMatchObject({
        ok: true,
    });
    expect(
        (await scorer.getScorablePredictions()).filter(
            (row) => row.userId === 'alice',
        ),
    ).toEqual([
        {
            userId: 'alice',
            homePrediction: 2,
            awayPrediction: 1,
            homeScore: 0,
            awayScore: 0,
            tournamentId: 'cup',
        },
    ]);
});

test('v2 creation stores UTC and no manufactured provider identifier', async () => {
    const response = await fixture.asUser('alice').matches.v2.create({
        slug: 'fixture-cup',
        homeTeam: 'Manual home',
        awayTeam: 'Manual away',
        startsAtLocal: '2026-01-15T20:00',
    });

    expect(response).toEqual({ ok: true, data: { slug: 'fixture-cup' } });
    expect(
        (await fixture.snapshot()).matches.find(
            (row) => row.homeTeam === 'Manual home',
        ),
    ).toMatchObject({
        startsAt: Date.parse('2026-01-15T19:00:00Z'),
        externalId: null,
        date: '2026-01-15',
        time: '20:00:00',
        homeScore: null,
        awayScore: null,
    });

    const before = await fixture.snapshot();

    for (const local of ['2026-03-29T02:30', '2026-10-25T02:30']) {
        expect(
            await fixture.asUser('alice').matches.v2.create({
                slug: 'fixture-cup',
                homeTeam: 'H',
                awayTeam: 'A',
                startsAtLocal: local,
            }),
        ).toMatchObject({
            ok: false,
            fieldErrors: { startsAtLocal: expect.any(String) },
        });
    }

    expect(await fixture.snapshot()).toEqual(before);
});

test('all boundaries enforce four elapsed hours and one-time 0:0 closure', async () => {
    const viewer = fixture.asUser('alice').matches;

    fixture.clock.advance(4 * 60 * 60 * 1000);
    const before = await fixture.snapshot();

    expect(await viewer.getRecentUnendedTournamentMatches('cup')).toEqual([]);
    expect(await viewer.v2.end(result)).toMatchObject({ ok: false });
    await expect(
        viewer.endTournamentMatch('fixture-cup', form(result)),
    ).rejects.toThrow('not ready');
    expect(await fixture.snapshot()).toEqual(before);

    fixture.clock.advance(1);
    expect(await viewer.getRecentUnendedTournamentMatches('cup')).toHaveLength(
        1,
    );
    expect(await viewer.v2.end(result)).toMatchObject({ ok: true });
    expect(await viewer.getRecentUnendedTournamentMatches('cup')).toEqual([]);
    expect(await viewer.getMatchById('match')).toMatchObject({
        hasEnded: true,
        status: 'closed',
        homeScore: 0,
        awayScore: 0,
    });

    const closed = await fixture.snapshot();

    expect(await viewer.v2.end({ ...result, homeScore: '5' })).toMatchObject({
        ok: false,
    });
    await expect(
        viewer.endTournamentMatch('fixture-cup', form(result)),
    ).rejects.toThrow('already closed');
    expect(await fixture.snapshot()).toEqual(closed);
});

test('concurrent participants cannot overwrite the first final result', async () => {
    await fixture.asUser('bob').tournaments.joinTournament('cup');
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);

    const results = await Promise.all([
        fixture.asUser('alice').matches.v2.end({ ...result, homeScore: '1' }),
        fixture.asUser('bob').matches.v2.end({ ...result, homeScore: '2' }),
    ]);

    expect(results.filter((response) => response.ok)).toHaveLength(1);
    expect(results.filter((response) => !response.ok)).toHaveLength(1);
    expect(
        (await fixture.snapshot()).matches.find((row) => row.id === 'match')
            ?.homeScore,
    ).toBe(results[0].ok ? 1 : 2);
});

test('v2 denies signed-out, nonparticipant and cross-tournament writes without effects', async () => {
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);
    const before = await fixture.snapshot();

    for (const user of [null, 'bob', 'outsider']) {
        expect(await fixture.asUser(user).matches.v2.end(result)).toMatchObject(
            { ok: false },
        );
        expect(
            await fixture.asUser(user).matches.v2.create({
                slug: 'fixture-cup',
                homeTeam: 'H',
                awayTeam: 'A',
                startsAtLocal: '2026-07-16T20:00',
            }),
        ).toMatchObject({ ok: false });
    }

    expect(
        await fixture
            .asUser('alice')
            .matches.v2.end({ ...result, matchId: 'other-match' }),
    ).toMatchObject({ ok: false });
    expect(await fixture.snapshot()).toEqual(before);
});

test('unbackfilled starts fail closed and never disclose other predictions', async () => {
    await fixture.asUser('bob').tournaments.joinTournament('cup');
    await fixture.db
        .update(matches)
        .set({ startsAt: null })
        .where(eq(matches.id, 'match'));
    fixture.clock.advance(10 * 60 * 60 * 1000);

    const viewer = fixture.asUser('bob');

    expect(await viewer.matches.getMatchById('match')).toMatchObject({
        status: 'unavailable',
        date: '',
        startTime: '',
        hasStarted: true,
    });
    expect(
        await viewer.matches.getTournamentMatchesWithPredictions(
            'cup',
            '2026-07-15',
        ),
    ).toEqual([]);
    expect(JSON.stringify(await viewer.matches.getAllMatches())).not.toContain(
        'Alice',
    );
    await expect(
        viewer.predictions.submitPrediction({
            matchId: 'match',
            homeScore: 1,
            awayScore: 0,
        }),
    ).rejects.toThrow('unavailable');
    expect(await viewer.matches.v2.end(result)).toMatchObject({ ok: false });
});

test('a started match remains unrecorded until explicit successful submission', async () => {
    fixture.clock.advance(24 * 60 * 60 * 1000);
    const viewer = fixture.asUser('alice').matches;

    expect(await viewer.getMatchById('match')).toMatchObject({
        hasEnded: false,
        status: 'started',
        homeScore: null,
        awayScore: null,
    });
    await fixture.client.execute(
        "CREATE TRIGGER reject_result BEFORE UPDATE OF homeScore ON matches BEGIN SELECT RAISE(ABORT, 'private-driver-error'); END",
    );
    const before = await fixture.snapshot();
    const response = await viewer.v2.end(result);

    expect(response).toMatchObject({ ok: false });
    expect(JSON.stringify(response)).not.toContain('private-driver-error');
    expect(await fixture.snapshot()).toEqual(before);
});
