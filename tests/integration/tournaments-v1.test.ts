import { afterEach, beforeEach, expect, test } from 'bun:test';
import { tournament } from '@/features/tournaments/schema';
import { createServerFixture } from '../support/server-fixture';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

beforeEach(async () => {
    fixture = await createServerFixture();
});

test('v1 authentication, field errors and not-found failures cannot write', async () => {
    const before = await fixture.snapshot();
    const signedOut = fixture.asUser(null).tournaments.v1;

    expect(await signedOut.getTournamentsV1()).toMatchObject({
        ok: false,
        code: 'UNAUTHENTICATED',
    });
    expect(
        await signedOut.createTournamentV1({
            name: 'Forbidden',
            category: 'football',
            startDate: '2026-07-16T20:00',
            userId: 'alice',
        }),
    ).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });

    const participant = fixture.asUser('alice').tournaments.v1;
    const invalid = await participant.createTournamentV1({
        name: ' ',
        category: '',
        startDate: '2026-02-30T20:00',
        arbitrarySecret: 'synthetic-private-input',
    });

    expect(invalid).toMatchObject({
        ok: false,
        code: 'INVALID_INPUT',
        fieldErrors: {
            name: 'Enter a tournament name.',
            category: 'Enter a category.',
            startDate: 'Enter a valid local date and time.',
        },
    });
    expect(JSON.stringify(invalid)).not.toContain('synthetic-private-input');
    expect(
        await participant.joinTournamentV1({ tournamentId: 'missing' }),
    ).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(
        await participant.joinTournamentV1({ tournamentId: ' ' }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await fixture.snapshot()).toEqual(before);
});

test('v1 create normalizes fields and slugs and keeps the creator outside the tournament', async () => {
    const viewer = fixture.asUser('alice').tournaments;
    const input = {
        name: '  !!!  ',
        category: '  football  ',
        startDate: '2026-07-16T20:00',
    };
    const first = await viewer.v1.createTournamentV1(input);
    const second = await viewer.v1.createTournamentV1(input);

    expect(first).toMatchObject({
        ok: true,
        data: {
            slug: 'tournament',
            title: '!!!',
            category: 'football',
            players: 0,
        },
    });
    expect(second).toMatchObject({
        ok: true,
        data: { slug: 'tournament-2', players: 0 },
    });

    if (!first.ok) {
        throw new Error('Expected successful creation.');
    }

    expect(await viewer.canAccessTournament(first.data.id)).toBe(false);
    expect(
        await viewer.v1.joinTournamentV1({ tournamentId: first.data.id }),
    ).toEqual({ ok: true, data: { success: true } });
    expect(
        await viewer.v1.joinTournamentV1({ tournamentId: first.data.id }),
    ).toEqual({ ok: true, data: { success: true } });
    expect((await viewer.v1.getTournamentBySlugV1('tournament'))?.players).toBe(
        1,
    );
});

test('real persistence failures return safe v1 errors and leave rows unchanged', async () => {
    const before = await fixture.snapshot();

    await fixture.client.execute(
        `CREATE TRIGGER reject_test_tournament BEFORE INSERT ON tournament BEGIN SELECT RAISE(ABORT, 'synthetic-private-driver-error'); END`,
    );

    const result = await fixture
        .asUser('alice')
        .tournaments.v1.createTournamentV1({
            name: 'Blocked Cup',
            category: 'football',
            startDate: '2026-07-16T20:00',
        });

    expect(result).toEqual({
        ok: false,
        code: 'PERSISTENCE_ERROR',
        message: 'Unable to load or save tournaments. Please try again.',
    });
    expect(JSON.stringify(result)).not.toContain(
        'synthetic-private-driver-error',
    );
    expect(await fixture.snapshot()).toEqual(before);
});

afterEach(() => {
    fixture?.close();
});

test('malformed historical tournament dates receive a neutral v1 status', async () => {
    await fixture.db.insert(tournament).values({
        id: 'invalid-start',
        name: 'Unknown start',
        slug: 'unknown-start',
        category: 'football',
        startDate: 'invalid',
    });

    const data = await fixture
        .asUser(null)
        .tournaments.v1.getPublicTournamentsV1();

    expect(
        data.availableTournaments.find((row) => row.id === 'invalid-start'),
    ).toMatchObject({ isLive: false, startStatus: 'invalid' });
});
