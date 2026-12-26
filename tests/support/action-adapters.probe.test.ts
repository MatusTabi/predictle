import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { createServerFixture, form } from './server-fixture';
import { parseCronSecret } from '../../lib/server/configuration';

// Run only in a child test process: module mocks must not affect other suites.
let fixture: Awaited<ReturnType<typeof createServerFixture>>;
let viewerId: string | null = 'alice';
let revalidationFails = false;
let matchReadFails = false;
let runtimeUnavailable = false;
const invalidations: string[] = [];
const score = mock(async () => ({
    finishedPredictions: 0,
    updatedParticipants: 0,
}));

const signIn = mock(
    async (provider: string, options: { redirectTo: string }) => {
        void provider;
        void options;
    },
);

mock.module('../../auth/auth', () => ({
    auth: async () => (viewerId ? { user: { id: viewerId } } : null),
    signIn,
}));

mock.module('../../lib/server/config', () => ({
    getCronSecret: () => parseCronSecret(process.env),
}));

mock.module('next/cache', () => ({
    revalidatePath: (path: string) => {
        invalidations.push(path);

        if (revalidationFails) {
            throw new Error('synthetic-private-cache-error');
        }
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

mock.module('../../src/features/matches/clock', () => ({
    matchNow: () => fixture.clock.now(),
}));

mock.module('../../src/shared/server/database', () => ({
    getDatabase: () => {
        if (runtimeUnavailable) {
            throw new Error('synthetic-private-runtime-error');
        }

        return fixture.db;
    },
}));

mock.module('../../backend/matches/service', () => ({
    addTournamentMatch: (slug: string, input: unknown) =>
        fixture.asUser(viewerId).matches.addTournamentMatch(slug, input),
    endTournamentMatch: (slug: string, input: unknown) =>
        fixture.asUser(viewerId).matches.endTournamentMatch(slug, input),
    getMatchById: (id: string) => {
        if (matchReadFails) {
            throw new Error('synthetic-private-read-error');
        }

        return fixture.asUser(viewerId).matches.getMatchById(id);
    },
}));

mock.module('../../backend/predictions/service', () => ({
    submitPrediction: (input: unknown) =>
        fixture.asUser(viewerId).predictions.submitPrediction(input),
}));

mock.module('../../backend/scoring/service', () => ({
    scoreFinishedTournamentMatches: score,
}));

const matchActions = await import('../../backend/matches/action');
const matchFeedback = await import('../../backend/matches/actions/v1');
const matchV2Actions = await import('../../src/features/matches/actions/v2');
const matchServer = await import('../../src/features/matches/server');
const tournamentActions =
    await import('../../src/features/tournaments/actions/v1');
const tournamentV2Actions =
    await import('../../src/features/tournaments/actions/v2');
const tournamentV3Actions =
    await import('../../src/features/tournaments/actions/v3');
const tournamentServer = await import('../../src/features/tournaments/server');
const predictionActions = await import('../../backend/predictions/action');
const predictionFeedback = await import('../../backend/predictions/actions/v1');
const cron = await import('../../src/app/api/cron/score/route');

beforeEach(async () => {
    fixture = await createServerFixture();
    viewerId = 'alice';
    revalidationFails = false;
    matchReadFails = false;
    runtimeUnavailable = false;
    invalidations.length = 0;
    score.mockClear();
    signIn.mockClear();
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

    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);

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

test('create v2 adapter returns detail with creator enrollment', async () => {
    expect(
        await tournamentV2Actions.createTournamentV2({
            name: 'Adapter Cup',
            category: 'football',
            startDate: '2026-07-16T20:00',
        }),
    ).toMatchObject({ ok: true, data: { slug: 'adapter-cup', players: 1 } });
    const created = await fixture
        .asUser(viewerId)
        .tournaments.getTournamentBySlug('adapter-cup');

    expect(created?.players).toBe(1);
    expect(invalidations).toEqual(['/tournament']);
});

test('v1 rejected inputs and persistence failures never invalidate or expose driver details', async () => {
    const before = await fixture.snapshot();
    const invalid = await tournamentV2Actions.createTournamentV2({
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

    const failed = await tournamentV2Actions.createTournamentV2({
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

test('retired synchronization has no exported action or persistence path', async () => {
    const before = await fixture.snapshot();

    expect(Object.hasOwn(matchActions, 'syncMatches')).toBe(false);
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('actual match v2 creation derives identity, validates and exposes no provider ID', async () => {
    const input = {
        slug: 'fixture-cup',
        homeTeam: 'V2 Home',
        awayTeam: 'V2 Away',
        startsAtLocal: '2027-07-15T20:00',
    };
    const before = await fixture.snapshot();

    for (const user of [null, 'bob']) {
        viewerId = user;
        expect(
            await matchV2Actions.createTournamentMatchV2(input),
        ).toMatchObject({ ok: false });
    }

    viewerId = 'alice';
    expect(
        await matchV2Actions.createTournamentMatchV2({
            ...input,
            startsAtLocal: '2026-10-25T02:30',
        }),
    ).toMatchObject({
        ok: false,
        fieldErrors: { startsAtLocal: expect.any(String) },
    });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
    expect(await matchV2Actions.createTournamentMatchV2(input)).toMatchObject({
        ok: true,
    });
    expect(
        (await fixture.snapshot()).matches.find(
            (row) => row.homeTeam === 'V2 Home',
        ),
    ).toMatchObject({
        externalId: null,
        startsAt: Date.parse('2027-07-15T18:00:00Z'),
    });
    const reads = await matchServer.getAllMatchesV2();

    const legacy = await matchServer.getMatchByIdV1('match');

    expect(legacy).not.toHaveProperty('startsAt');
    expect(legacy).not.toHaveProperty('status');
    expect(legacy?.externalId).toBe('fixture-match');

    expect(reads.every((row) => !Object.hasOwn(row, 'externalId'))).toBe(true);
    expect(reads.find((row) => row.homeTeam === 'V2 Home')?.startsAt).toBe(
        '2027-07-15T18:00:00.000Z',
    );
});

test('actual v2 result adapter enforces timing and immutable closure even after refresh failure', async () => {
    const input = {
        slug: 'fixture-cup',
        matchId: 'match',
        homeScore: '0',
        awayScore: '0',
    };

    await fixture.client.execute({
        sql: "UPDATE matches SET starts_at = ? WHERE id = 'match'",
        args: [Date.parse('2099-01-01T00:00:00Z')],
    });
    const before = await fixture.snapshot();

    expect(await matchV2Actions.endTournamentMatchV2(input)).toMatchObject({
        ok: false,
    });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
    await fixture.client.execute({
        sql: "UPDATE matches SET starts_at = ? WHERE id = 'match'",
        args: [Date.parse('2026-07-15T18:00:00Z')],
    });
    revalidationFails = true;
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);
    expect(await matchV2Actions.endTournamentMatchV2(input)).toMatchObject({
        ok: true,
        refreshWarning: true,
    });
    const closed = await fixture.snapshot();

    expect(
        await matchV2Actions.endTournamentMatchV2({ ...input, homeScore: '9' }),
    ).toMatchObject({ ok: false });
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);
    expect(
        await matchFeedback.endTournamentMatchV1({ ...input, homeScore: '9' }),
    ).toMatchObject({ ok: false });
    expect(await fixture.snapshot()).toEqual(closed);
});

test('v2 reads distinguish unbackfilled data from empty schedules and fail safely on runtime faults', async () => {
    await fixture.client.execute(
        "UPDATE matches SET starts_at = NULL WHERE id = 'match'",
    );
    const before = await fixture.snapshot();

    await expect(
        matchServer.getReadyTournamentMatchesV2('cup'),
    ).rejects.toThrow('backfill');
    await expect(
        matchServer.getTournamentMatchesWithPredictionsV2('cup', '2026-07-15'),
    ).rejects.toThrow('backfill');
    runtimeUnavailable = true;
    const failed = await matchV2Actions.createTournamentMatchV2({
        slug: 'fixture-cup',
        homeTeam: 'H',
        awayTeam: 'A',
        startsAtLocal: '2027-07-15T20:00',
    });

    expect(failed).toMatchObject({ ok: false });
    expect(JSON.stringify(failed)).not.toContain('synthetic-private');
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

test('v2 exported mutations reject signed-out sessions and v1 creation is retired', async () => {
    const before = await fixture.snapshot();
    viewerId = null;

    for (const result of [
        await tournamentV2Actions.createTournamentV2({}),
        await tournamentV2Actions.joinTournamentV2({ tournamentId: 'cup' }),
        await tournamentV2Actions.updateTournamentSettingsV2({
            tournamentId: 'cup',
            joiningMode: 'invite-only',
        }),
        await tournamentV2Actions.createInvitationV2({ tournamentId: 'cup' }),
        await tournamentV2Actions.joinInvitationV2({
            tournamentId: 'cup',
            token: 'a'.repeat(64),
        }),
    ]) {
        expect(result).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
    }

    viewerId = 'alice';
    expect(
        await tournamentActions.createTournamentV1({ name: 'Old Cup' }),
    ).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('invitation sign-in uses a fixed validated return path and never creates membership', async () => {
    await tournamentV2Actions.updateTournamentSettingsV2({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    const issued = await tournamentV2Actions.createInvitationV2({
        tournamentId: 'cup',
    });

    if (!issued.ok) {
        throw new Error('Expected invitation issuance.');
    }

    viewerId = null;
    invalidations.length = 0;
    const before = await fixture.snapshot();
    const page = await tournamentServer.getInvitationPageV2(issued.data.token);

    expect(page).toMatchObject({
        signedIn: false,
        isParticipant: false,
        tournament: { title: 'Fixture Cup' },
    });
    expect(
        await tournamentServer.getTournamentBySlugV1('fixture-cup'),
    ).toBeNull();
    expect(
        await tournamentServer.getTournamentBySlugV2('fixture-cup'),
    ).toBeNull();
    expect(
        await tournamentV2Actions.signInForInvitationV2({
            token: issued.data.token,
        }),
    ).toMatchObject({ ok: true });
    expect(signIn).toHaveBeenCalledWith('google', {
        redirectTo: `/invite/${issued.data.token}`,
    });
    expect(
        await tournamentV2Actions.signInForInvitationV2({
            token: issued.data.token,
            redirectTo: 'https://example.invalid',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await tournamentV2Actions.signInForInvitationV2({ token: '../cup' }),
    ).toMatchObject({ ok: false });
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('invite action derives the joining user from session and invalidates only after success', async () => {
    await tournamentV2Actions.updateTournamentSettingsV2({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    const issued = await tournamentV2Actions.createInvitationV2({
        tournamentId: 'cup',
    });

    if (!issued.ok) {
        throw new Error('Expected invitation issuance.');
    }

    viewerId = 'bob';
    invalidations.length = 0;
    expect(
        await tournamentV2Actions.joinInvitationV2({
            tournamentId: 'cup',
            token: issued.data.token,
            userId: 'outsider',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await tournamentActions.joinTournamentV1({
            tournamentId: 'cup',
            token: issued.data.token,
        }),
    ).toMatchObject({ ok: false });
    expect(invalidations).toEqual([]);
    expect(
        await tournamentV2Actions.joinInvitationV2({
            tournamentId: 'cup',
            token: issued.data.token,
        }),
    ).toMatchObject({ ok: true });
    expect(invalidations).toEqual(['/tournament']);
    expect(
        await fixture.asUser('bob').tournaments.canAccessTournament('cup'),
    ).toBe(true);
    expect(
        await fixture.asUser('outsider').tournaments.canAccessTournament('cup'),
    ).toBe(false);

    await tournamentV3Actions.createInvitationV3({ tournamentId: 'cup' });
    invalidations.length = 0;
    expect(
        await tournamentV2Actions.joinInvitationV2({
            tournamentId: 'cup',
            token: issued.data.token,
        }),
    ).toMatchObject({ ok: false });
    expect(
        await tournamentV2Actions.signInForInvitationV2({
            token: issued.data.token,
        }),
    ).toMatchObject({ ok: false });
    expect(invalidations).toEqual([]);
    expect(signIn).not.toHaveBeenCalled();
});

test('retired v2 revocation cannot reach runtime, delete a link or invalidate reads', async () => {
    await tournamentV3Actions.updateTournamentSettingsV3({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    const issued = await tournamentV3Actions.createInvitationV3({
        tournamentId: 'cup',
    });
    const before = await fixture.snapshot();

    expect(issued.ok).toBe(true);
    invalidations.length = 0;
    runtimeUnavailable = true;

    for (const user of [null, 'alice', 'bob']) {
        viewerId = user;

        const result = await tournamentV2Actions.revokeInvitationV2({
            tournamentId: 'cup',
        });

        expect(result).toMatchObject({ ok: false, code: 'FORBIDDEN' });
        expect(JSON.stringify(result)).not.toContain('synthetic-private');
    }

    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('v3 management requires a participant and validates inputs before writes', async () => {
    const before = await fixture.snapshot();

    for (const user of [null, 'bob', 'outsider']) {
        viewerId = user;

        for (const result of [
            await tournamentV3Actions.updateTournamentSettingsV3({
                tournamentId: 'cup',
                joiningMode: 'invite-only',
            }),
            await tournamentV3Actions.createInvitationV3({
                tournamentId: 'cup',
            }),
            await tournamentServer.getTournamentSettingsV3('cup'),
        ]) {
            expect(result).toMatchObject({
                ok: false,
                code: user ? 'FORBIDDEN' : 'UNAUTHENTICATED',
            });
        }
    }

    viewerId = 'alice';
    expect(
        await tournamentV3Actions.updateTournamentSettingsV3({
            tournamentId: 'cup',
            joiningMode: 'unknown',
        }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('actual tournament v2/v3 adapters preserve committed success when revalidation fails', async () => {
    revalidationFails = true;

    const created = await tournamentV2Actions.createTournamentV2({
        name: 'Committed Cup',
        category: 'football',
        startDate: '2026-07-16T20:00',
    });
    const changed = await tournamentV3Actions.updateTournamentSettingsV3({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    const issued = await tournamentV3Actions.createInvitationV3({
        tournamentId: 'cup',
    });

    for (const result of [created, changed, issued]) {
        expect(result).toMatchObject({ ok: true, refreshWarning: true });
        expect(JSON.stringify(result)).not.toContain('synthetic-private');
    }

    const snapshot = await fixture.snapshot();
    const tournaments = snapshot.tournaments.filter(
        (row) => row.slug === 'committed-cup',
    );

    expect(tournaments).toHaveLength(1);
    expect(
        snapshot.participants.filter(
            (row) => row.tournamentId === tournaments[0].id,
        ),
    ).toHaveLength(1);
    expect(snapshot.invitations).toHaveLength(1);
    expect(invalidations).toEqual([
        '/tournament',
        '/tournament',
        '/tournament',
    ]);
});

test('versioned match feedback preserves authorization, relationship checks and safe validation', async () => {
    const before = await fixture.snapshot();
    const input = {
        slug: 'fixture-cup',
        homeTeam: 'Feedback Home',
        awayTeam: 'Feedback Away',
        startsAt: '2026-07-16T20:00',
    };

    for (const user of [null, 'bob', 'outsider']) {
        viewerId = user;

        expect(await matchFeedback.addTournamentMatchV1(input)).toMatchObject({
            ok: false,
        });
        expect(
            await matchFeedback.endTournamentMatchV1({
                slug: 'fixture-cup',
                matchId: 'match',
                homeScore: '1',
                awayScore: '0',
            }),
        ).toMatchObject({ ok: false });
    }

    viewerId = 'alice';
    expect(
        await matchFeedback.endTournamentMatchV1({
            slug: 'fixture-cup',
            matchId: 'other-match',
            homeScore: '1',
            awayScore: '0',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await matchFeedback.addTournamentMatchV1({ ...input, homeTeam: '' }),
    ).toMatchObject({
        ok: false,
        fieldErrors: { homeTeam: 'Enter the home team.' },
    });
    expect(
        await matchFeedback.endTournamentMatchV1({
            slug: 'fixture-cup',
            matchId: 'match',
            homeScore: '-1',
            awayScore: '0',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await matchFeedback.addTournamentMatchV1({ ...input, userId: 'bob' }),
    ).toMatchObject({ ok: false });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);
});

test('actual match feedback adapters report saved results after cache failure without redirecting', async () => {
    revalidationFails = true;
    fixture.clock.advance(4 * 60 * 60 * 1000 + 1);

    const added = await matchFeedback.addTournamentMatchV1({
        slug: 'fixture-cup',
        homeTeam: 'Saved Home',
        awayTeam: 'Saved Away',
        startsAt: '2026-07-16T20:00',
    });
    const ended = await matchFeedback.endTournamentMatchV1({
        slug: 'fixture-cup',
        matchId: 'match',
        homeScore: '0',
        awayScore: '0',
    });

    for (const result of [added, ended]) {
        expect(result).toEqual({
            ok: true,
            data: { slug: 'fixture-cup' },
            refreshWarning: true,
        });
        expect(JSON.stringify(result)).not.toContain('synthetic-private');
    }

    const snapshot = await fixture.snapshot();

    expect(
        snapshot.matches.filter((row) => row.homeTeam === 'Saved Home'),
    ).toHaveLength(1);
    expect(snapshot.matches.find((row) => row.id === 'match')).toMatchObject({
        homeScore: 0,
        awayScore: 0,
    });
    expect(invalidations).toEqual([
        '/tournament/fixture-cup',
        '/tournament/fixture-cup',
    ]);
});

test.each(['read', 'revalidation', 'both'])(
    'actual prediction feedback survives post-commit %s failure without repeating the write',
    async (failure) => {
        viewerId = 'bob';
        matchReadFails = failure !== 'revalidation';
        revalidationFails = failure !== 'read';

        const result = await predictionFeedback.submitPredictionV1({
            matchId: 'other-match',
            homeScore: 3,
            awayScore: 2,
        });

        expect(result).toMatchObject({ ok: true, refreshWarning: true });
        expect(JSON.stringify(result)).not.toContain('synthetic-private');

        if (result.ok) {
            if (matchReadFails) {
                expect(result.data.match).toBeNull();
            } else {
                expect(result.data.match?.userPrediction).toEqual({
                    homeScore: 3,
                    awayScore: 2,
                });
            }
        }

        const snapshot = await fixture.snapshot();

        expect(
            snapshot.predictions.filter(
                (row) => row.userId === 'bob' && row.matchId === 'other-match',
            ),
        ).toHaveLength(1);
        expect(
            snapshot.participants.find(
                (row) => row.userId === 'bob' && row.tournamentId === 'other',
            )?.totalPredictions,
        ).toBe(1);
        expect(invalidations).toEqual(['/tournament']);
    },
);

test('v1 prediction feedback preserves session, privacy, exact deadline and input guards', async () => {
    const payload = { matchId: 'match', homeScore: 3, awayScore: 2 };
    const before = await fixture.snapshot();

    for (const user of [null, 'bob', 'outsider']) {
        viewerId = user;

        expect(
            await predictionFeedback.submitPredictionV1(payload),
        ).toMatchObject({ ok: false });
    }

    viewerId = 'alice';
    expect(
        await predictionFeedback.submitPredictionV1({
            ...payload,
            userId: 'bob',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await predictionFeedback.submitPredictionV1({
            ...payload,
            homeScore: -1,
        }),
    ).toMatchObject({ ok: false });
    expect(await fixture.snapshot()).toEqual(before);
    expect(invalidations).toEqual([]);

    const result = await predictionFeedback.submitPredictionV1(payload);

    expect(result).toMatchObject({
        ok: true,
        data: { match: { userPrediction: { homeScore: 3, awayScore: 2 } } },
    });
    expect(JSON.stringify(result)).not.toContain('outsider');
    invalidations.length = 0;
    fixture.clock.advance(1);

    const saved = await fixture.snapshot();

    expect(await predictionFeedback.submitPredictionV1(payload)).toMatchObject({
        ok: false,
    });
    expect(await fixture.snapshot()).toEqual(saved);
    expect(invalidations).toEqual([]);
});
