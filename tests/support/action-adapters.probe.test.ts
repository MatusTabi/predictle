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

// Tournament probes execute its real runtime, boundary, operations and repository.
// Only external infrastructure is substituted, within this isolated child.
mock.module('server-only', () => ({}));

mock.module('../../src/shared/server/database', () => ({
    getDatabase: () => fixture.db,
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
const tournamentActions =
    await import('../../src/features/tournaments/actions/v1');
const predictionActions = await import('../../backend/predictions/action');
const cron = await import('../../src/app/api/cron/score/route');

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
    expect(
        await tournamentActions.joinTournamentV1({ tournamentId: 'cup' }),
    ).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
    expect(await tournamentActions.createTournamentV1({})).toMatchObject({
        ok: false,
        code: 'UNAUTHENTICATED',
    });
    expect(await tournamentActions.getTournamentsV1()).toMatchObject({
        ok: false,
        code: 'UNAUTHENTICATED',
    });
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
    const before = await tournamentActions.getTournamentsV1();

    expect(
        before.ok && before.data.activeTournaments.map((cup) => cup.id),
    ).toEqual(['cup']);
    expect(
        await tournamentActions.joinTournamentV1({
            tournamentId: 'other',
            userId: 'bob',
        }),
    ).toEqual({
        ok: true,
        data: { success: true },
    });
    expect(invalidations).toEqual(['/tournament']);
    const after = await tournamentActions.getTournamentsV1();

    expect(after.ok && after.data.activeTournaments).toHaveLength(2);
    expect(
        await fixture.asUser('bob').tournaments.canAccessTournament('cup'),
    ).toBe(false);
});

test('create v1 adapter returns detail without creator enrollment', async () => {
    expect(
        await tournamentActions.createTournamentV1({
            name: 'Adapter Cup',
            category: 'football',
            startDate: '2026-07-16T20:00',
        }),
    ).toMatchObject({ ok: true, data: { slug: 'adapter-cup', players: 0 } });
    const created = await fixture
        .asUser(viewerId)
        .tournaments.getTournamentBySlug('adapter-cup');

    expect(created?.players).toBe(0);
    expect(invalidations).toEqual(['/tournament']);
});

test('v1 rejected inputs and persistence failures never invalidate or expose driver details', async () => {
    const before = await fixture.snapshot();
    const invalid = await tournamentActions.createTournamentV1({
        name: '',
        category: '',
        startDate: 'invalid',
    });

    expect(invalid).toMatchObject({
        ok: false,
        code: 'INVALID_INPUT',
        fieldErrors: { name: 'Enter a tournament name.' },
    });
    expect(
        await tournamentActions.joinTournamentV1({ tournamentId: 'missing' }),
    ).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    await fixture.client.execute(
        `CREATE TRIGGER reject_adapter_tournament BEFORE INSERT ON tournament BEGIN SELECT RAISE(ABORT, 'synthetic-private-adapter-driver'); END`,
    );

    const failed = await tournamentActions.createTournamentV1({
        name: 'Rejected Cup',
        category: 'football',
        startDate: '2026-07-16T20:00',
    });

    expect(failed).toMatchObject({ ok: false, code: 'PERSISTENCE_ERROR' });
    expect(JSON.stringify(failed)).not.toContain(
        'synthetic-private-adapter-driver',
    );
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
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
