import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { createServerFixture, form } from './server-fixture';
import { parseCronSecret } from '../../lib/server/configuration';

// Run only in a child test process: module mocks must not affect other suites.
let fixture: Awaited<ReturnType<typeof createServerFixture>>;
let viewerId: string | null = 'alice';
const invalidations: string[] = [];
const score = mock(async () => ({
    finishedPredictions: 0,
    updatedParticipants: 0,
}));

mock.module('../../auth/auth', () => ({
    auth: async () => (viewerId ? { user: { id: viewerId } } : null),
}));

mock.module('../../lib/server/config', () => ({
    getCronSecret: () => parseCronSecret(process.env),
}));

mock.module('next/cache', () => ({
    revalidatePath: (path: string) => {
        invalidations.push(path);
    },
}));

mock.module('next/navigation', () => ({
    redirect: (path: string): never => {
        throw new Error(`redirect:${path}`);
    },
}));

mock.module('../../backend/tournament/service', () => ({
    getActiveTournaments: () =>
        fixture.asUser(viewerId).tournaments.getActiveTournaments(),
    getAvailableTournaments: () =>
        fixture.asUser(viewerId).tournaments.getAvailableTournaments(),
    joinTournament: (input: unknown) =>
        fixture.asUser(viewerId).tournaments.joinTournament(input),
    createTournament: (input: unknown) =>
        fixture.asUser(viewerId).tournaments.createTournament(input),
}));

mock.module('../../backend/matches/service', () => ({
    addTournamentMatch: (slug: string, input: unknown) =>
        fixture.asUser(viewerId).matches.addTournamentMatch(slug, input),
    endTournamentMatch: (slug: string, input: unknown) =>
        fixture.asUser(viewerId).matches.endTournamentMatch(slug, input),
    getMatchById: (id: string) =>
        fixture.asUser(viewerId).matches.getMatchById(id),
}));

mock.module('../../backend/predictions/service', () => ({
    submitPrediction: (input: unknown) =>
        fixture.asUser(viewerId).predictions.submitPrediction(input),
}));

mock.module('../../backend/scoring/service', () => ({
    scoreFinishedTournamentMatches: score,
}));

const matchActions = await import('../../backend/matches/action');
const tournamentActions = await import('../../backend/tournament/action');
const predictionActions = await import('../../backend/predictions/action');
const cron = await import('../../app/api/cron/score/route');

beforeEach(async () => {
    fixture = await createServerFixture();
    viewerId = 'alice';
    invalidations.length = 0;
    score.mockClear();
    delete process.env.CRON_SECRET;
});

afterEach(() => {
    fixture?.close();
    delete process.env.CRON_SECRET;
});

test('signed-out exported actions cannot write or invalidate', async () => {
    viewerId = null;
    const before = await fixture.snapshot();

    await expect(
        matchActions.addTournamentMatchAction('fixture-cup', form({})),
    ).rejects.toThrow('Sign in');
    await expect(
        matchActions.endTournamentMatchAction('fixture-cup', form({})),
    ).rejects.toThrow('Sign in');
    await expect(
        predictionActions.submitPredictionAction({
            matchId: 'match',
            homeScore: 0,
            awayScore: 0,
        }),
    ).rejects.toThrow('Sign in');
    await expect(tournamentActions.joinTournamentAction('cup')).rejects.toThrow(
        'Sign in',
    );
    await expect(
        tournamentActions.createTournamentAction(form({})),
    ).rejects.toThrow('Sign in');
    await expect(tournamentActions.getTournamentsAction()).rejects.toThrow(
        'Sign in',
    );
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('add-match adapter validates, saves and only then revalidates/redirects', async () => {
    await expect(
        matchActions.addTournamentMatchAction(
            'fixture-cup',
            form({
                homeTeam: 'Adapter Home',
                awayTeam: 'Adapter Away',
                startsAt: '2026-07-16T20:00',
            }),
        ),
    ).rejects.toThrow('redirect:/tournament/fixture-cup/matches/edit');

    expect(
        (await fixture.snapshot()).matches.some(
            (match) => match.homeTeam === 'Adapter Home',
        ),
    ).toBe(true);
    expect(invalidations).toEqual(['/tournament/fixture-cup']);
});

test('result adapter cannot revalidate after cross-tournament or invalid-score attempts', async () => {
    await expect(
        matchActions.endTournamentMatchAction(
            'fixture-cup',
            form({ matchId: 'other-match', homeScore: '0', awayScore: '0' }),
        ),
    ).rejects.toThrow('not found in this tournament');
    await expect(
        matchActions.endTournamentMatchAction(
            'fixture-cup',
            form({ matchId: 'match', awayScore: '0' }),
        ),
    ).rejects.toThrow('Invalid input');
    expect(invalidations).toEqual([]);

    await expect(
        matchActions.endTournamentMatchAction(
            'fixture-cup',
            form({ matchId: 'match', homeScore: '0', awayScore: '0' }),
        ),
    ).rejects.toThrow('redirect:/tournament/fixture-cup/matches/edit');
    expect(invalidations).toEqual(['/tournament/fixture-cup']);
});

test('prediction adapter returns only the session owner prediction and refreshes reads', async () => {
    const payload = {
        matchId: 'match',
        userId: 'bob',
        homeScore: 3,
        awayScore: 2,
    };
    const response = await predictionActions.submitPredictionAction(payload);

    expect(response.success).toBe(true);
    expect(response.match?.userPrediction).toEqual({
        homeScore: 3,
        awayScore: 2,
    });
    expect(JSON.stringify(response)).not.toContain('outsider');
    expect(invalidations).toEqual(['/tournament']);

    invalidations.length = 0;
    fixture.clock.advance(1);
    await expect(
        predictionActions.submitPredictionAction(payload),
    ).rejects.toThrow('already started');
    expect(invalidations).toEqual([]);
});

test('tournament list/join adapters use session identity and refresh after joining', async () => {
    const before = await tournamentActions.getTournamentsAction();

    expect(before.activeTournaments.map((cup) => cup.id)).toEqual(['cup']);
    expect(await tournamentActions.joinTournamentAction('other')).toEqual({
        success: true,
    });
    expect(invalidations).toEqual(['/tournament']);
    expect(
        (await tournamentActions.getTournamentsAction()).activeTournaments,
    ).toHaveLength(2);
});

test('create adapter preserves redirect without creator enrollment', async () => {
    await expect(
        tournamentActions.createTournamentAction(
            form({
                name: 'Adapter Cup',
                category: 'football',
                startDate: '2026-07-16T20:00',
            }),
        ),
    ).rejects.toThrow('redirect:/tournament/adapter-cup');
    const created = await fixture
        .asUser(viewerId)
        .tournaments.getTournamentBySlug('adapter-cup');

    expect(created?.players).toBe(0);
    expect(invalidations).toEqual(['/tournament']);
});

test('exported deprecated sync is disabled and leaves persistence unchanged', async () => {
    const before = await fixture.snapshot();

    await expect(matchActions.syncMatches()).rejects.toThrow(
        'synchronization is disabled',
    );
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('cron route wiring fails closed and only calls scoring for authorized requests', async () => {
    const request = new Request('https://example.invalid/api/cron/score');

    expect((await cron.GET(request)).status).toBe(503);
    process.env.CRON_SECRET = 'fixture-secret';
    expect((await cron.GET(request)).status).toBe(401);
    expect(score).not.toHaveBeenCalled();

    expect(
        (
            await cron.GET(
                new Request(request, {
                    headers: { authorization: 'Bearer fixture-secret' },
                }),
            )
        ).status,
    ).toBe(200);
    expect(score).toHaveBeenCalledTimes(1);
});
