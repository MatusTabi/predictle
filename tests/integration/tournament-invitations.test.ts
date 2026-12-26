import { afterEach, beforeEach, expect, test } from 'bun:test';
import {
    tournamentInvite,
    tournamentParticipant,
} from '@/features/tournaments/schema';
import { createServerFixture } from '../support/server-fixture';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

beforeEach(async () => {
    fixture = await createServerFixture();
});

afterEach(() => {
    fixture?.close();
});

const privateCup = async () => {
    const participant = fixture.asUser('alice').tournaments;

    await participant.updateSettings({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });

    return participant;
};

test('v2 creation defaults private, enrolls the creator, and can explicitly create open', async () => {
    const owner = fixture.asUser('alice').tournaments;
    const input = {
        name: 'Private Cup',
        category: 'hockey',
        startDate: '2026-07-16T20:00',
    };
    const created = await owner.createTournament(input);

    expect(created).toMatchObject({ joiningMode: 'invite-only', players: 1 });
    expect(await owner.canAccessTournament(created.id)).toBe(true);
    expect(
        await fixture
            .asUser('bob')
            .tournaments.getTournamentBySlug(created.slug),
    ).toBeNull();
    expect(
        await owner.createTournament({ ...input, joiningMode: 'open' }),
    ).toMatchObject({ joiningMode: 'open', players: 1 });
});

test('failed creator enrollment rolls the new tournament back', async () => {
    const before = await fixture.snapshot();

    await fixture.client.execute(
        "CREATE TRIGGER reject_creator BEFORE INSERT ON tournament_participant WHEN NEW.tournamentId NOT IN ('cup', 'other') BEGIN SELECT RAISE(ABORT, 'synthetic-private-membership-error'); END",
    );
    const result = await fixture
        .asUser('alice')
        .tournaments.v2.createTournamentV2({
            name: 'Rejected',
            category: 'hockey',
            startDate: '2026-07-16T20:00',
        });

    expect(result).toMatchObject({ ok: false, code: 'PERSISTENCE_ERROR' });
    expect(JSON.stringify(result)).not.toContain(
        'synthetic-private-membership-error',
    );
    expect(await fixture.snapshot()).toEqual(before);
});

test('hidden tournament metadata is filtered before v1/v2 and legacy serialization', async () => {
    await privateCup();

    for (const user of [null, 'bob', 'outsider']) {
        const viewer = fixture.asUser(user).tournaments;

        expect(await viewer.getTournamentBySlug('fixture-cup')).toBeNull();
        expect(await viewer.v1.getTournamentBySlugV1('fixture-cup')).toBeNull();
        expect(await viewer.v2.getTournamentBySlugV2('fixture-cup')).toBeNull();

        for (const data of [
            await viewer.v1.getPublicTournamentsV1(),
            await viewer.v2.getPublicTournamentsV2(),
        ]) {
            expect(JSON.stringify(data)).not.toContain('Fixture Cup');
        }

        expect(
            await viewer.v1.joinTournamentV1({ tournamentId: 'cup' }),
        ).toMatchObject({
            ok: false,
            code: user ? 'NOT_FOUND' : 'UNAUTHENTICATED',
        });
        expect(
            await viewer.v2.joinTournamentV2({ tournamentId: 'cup' }),
        ).toMatchObject({
            ok: false,
            code: user ? 'NOT_FOUND' : 'UNAUTHENTICATED',
        });
    }

    expect(
        await fixture
            .asUser('alice')
            .tournaments.getTournamentBySlug('fixture-cup'),
    ).toMatchObject({ id: 'cup' });
});

test('only participants can manage settings or retrieve the existing token', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const before = await fixture.snapshot();

    for (const user of [null, 'bob', 'outsider']) {
        const boundary = fixture.asUser(user).tournaments.v3;

        for (const result of [
            await boundary.getSettingsV3({ tournamentId: 'cup' }),
            await boundary.updateSettingsV3({
                tournamentId: 'cup',
                joiningMode: 'open',
            }),
            await boundary.createInvitationV3({ tournamentId: 'cup' }),
        ]) {
            expect(result).toMatchObject({
                ok: false,
                code: user ? 'FORBIDDEN' : 'UNAUTHENTICATED',
            });
            expect(JSON.stringify(result)).not.toContain(invitation.token);
        }
    }

    expect(await fixture.snapshot()).toEqual(before);
    expect(
        (await participant.getSettings({ tournamentId: 'cup' })).invitation,
    ).toEqual(invitation);
});

test('valid previews expose only basic metadata and never admit a signed-out user', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const visitor = fixture.asUser(null).tournaments;
    const preview = await visitor.v2.previewInvitationV2({
        token: invitation.token,
    });

    expect(preview).toMatchObject({ title: 'Fixture Cup', players: 1 });
    expect(Object.keys(preview ?? {}).sort()).toEqual([
        'category',
        'id',
        'isLive',
        'joiningMode',
        'players',
        'slug',
        'startDate',
        'startStatus',
        'title',
    ]);
    expect(JSON.stringify(preview)).not.toContain(invitation.token);
    expect(JSON.stringify(preview)).not.toContain('Alice');
    const before = await fixture.snapshot();

    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: invitation.token,
        }),
    ).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
    expect(await fixture.snapshot()).toEqual(before);
});

test('reusable concurrent joining preserves unique membership IDs and statistics', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const original = (await fixture.snapshot()).participants.find(
        (row) => row.userId === 'alice' && row.tournamentId === 'cup',
    );
    const payload = { tournamentId: 'cup', token: invitation.token };

    const results = await Promise.all(
        ['alice', 'bob', 'bob', 'outsider', 'outsider'].map((user) =>
            fixture.asUser(user).tournaments.v2.joinInvitationV2(payload),
        ),
    );

    expect(results.every((result) => result.ok)).toBe(true);
    const rows = (await fixture.snapshot()).participants.filter(
        (row) => row.tournamentId === 'cup',
    );

    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.userId === 'alice')).toEqual(original);
    expect(rows.find((row) => row.userId === 'bob')).toMatchObject({
        totalPredictions: 0,
        points: 0,
    });
    expect(
        (
            await fixture
                .asUser('bob')
                .tournaments.getSettings({ tournamentId: 'cup' })
        ).invitation,
    ).toEqual(invitation);
    const reset = await fixture
        .asUser('bob')
        .tournaments.v3.createInvitationV3({ tournamentId: 'cup' });

    expect(reset.ok).toBe(true);

    if (!reset.ok) {
        throw new Error('Expected participant reset.');
    }

    expect(reset.data.token).not.toBe(invitation.token);
    expect(
        (await participant.getSettings({ tournamentId: 'cup' })).invitation,
    ).toEqual(reset.data);
});

test('server deadline accepts one millisecond before expiry and rejects exactly at and after it', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });

    expect(invitation.expiresAt - fixture.clock.now().getTime()).toBe(
        3_600_000,
    );
    fixture.clock.advance(3_599_999);
    expect(
        await fixture.asUser('bob').tournaments.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: invitation.token,
        }),
    ).toMatchObject({ ok: true });
    fixture.clock.advance(1);
    const before = await fixture.snapshot();

    for (const offset of [0, 1]) {
        fixture.clock.advance(offset);
        expect(
            await participant.previewInvitation({ token: invitation.token }),
        ).toBeNull();
        expect(
            await fixture.asUser('outsider').tournaments.v2.joinInvitationV2({
                tournamentId: 'cup',
                token: invitation.token,
            }),
        ).toMatchObject({ ok: false, code: 'NOT_FOUND' });
        expect(
            (await participant.getSettings({ tournamentId: 'cup' })).invitation,
        ).toBeNull();
    }

    expect(await fixture.snapshot()).toEqual(before);
});

test('reset invalidates the old preview; retired revocation cannot delete the replacement', async () => {
    const participant = await privateCup();
    const old = await participant.createInvitation({ tournamentId: 'cup' });
    const visitor = fixture.asUser('bob').tournaments;

    expect(
        await visitor.previewInvitation({ token: old.token }),
    ).not.toBeNull();
    const current = await participant.createInvitation({ tournamentId: 'cup' });

    expect(current.token).not.toBe(old.token);
    expect(await fixture.db.select().from(tournamentInvite)).toHaveLength(1);
    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: old.token,
        }),
    ).toMatchObject({ ok: false });
    const before = await fixture.snapshot();

    for (const user of [null, 'alice', 'bob', 'outsider']) {
        expect(
            await fixture
                .asUser(user)
                .tournaments.v2.revokeInvitationV2({ tournamentId: 'cup' }),
        ).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    }

    expect(await fixture.snapshot()).toEqual(before);
    expect(
        await visitor.previewInvitation({ token: current.token }),
    ).not.toBeNull();
    expect(participant.v3).not.toHaveProperty('revokeInvitationV3');
    expect(participant).not.toHaveProperty('revokeInvitation');

    await participant.v3.updateSettingsV3({
        tournamentId: 'cup',
        joiningMode: 'open',
    });
    expect(
        await visitor.previewInvitation({ token: current.token }),
    ).toBeNull();
    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: current.token,
        }),
    ).toMatchObject({ ok: false });
});

test('cross-tournament tokens and malformed inputs cannot admit or mutate', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const before = await fixture.snapshot();
    const visitor = fixture.asUser('outsider').tournaments;

    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'other',
            token: invitation.token,
        }),
    ).toMatchObject({ ok: false });
    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: 'bad',
        }),
    ).toMatchObject({ ok: false });
    expect(
        await participant.v2.updateSettingsV2({
            tournamentId: 'cup',
            joiningMode: 'invalid',
        }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(
        await participant.v2.createInvitationV2({
            tournamentId: 'cup',
            expiresAt: 999,
        }),
    ).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(
        await visitor.previewInvitation({ token: 'f'.repeat(64) }),
    ).toBeNull();
    expect(await fixture.snapshot()).toEqual(before);
});

test('no-op settings preserve invites; switching modes invalidates them without removing members', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const before = (await fixture.snapshot()).participants;

    await participant.updateSettings({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    expect(
        (await participant.getSettings({ tournamentId: 'cup' })).invitation,
    ).toEqual(invitation);
    await participant.updateSettings({
        tournamentId: 'cup',
        joiningMode: 'open',
    });

    const visitor = fixture.asUser('bob').tournaments;
    expect(
        await visitor.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: invitation.token,
        }),
    ).toMatchObject({ ok: false });
    expect((await fixture.snapshot()).participants).toEqual(before);
    expect(await participant.canAccessTournament('cup')).toBe(true);
    expect(
        await participant.v2.createInvitationV2({ tournamentId: 'cup' }),
    ).toMatchObject({ ok: false });
    expect(
        await visitor.v1.joinTournamentV1({ tournamentId: 'cup' }),
    ).toMatchObject({ ok: true });
    await participant.updateSettings({
        tournamentId: 'cup',
        joiningMode: 'invite-only',
    });
    expect(
        await visitor.previewInvitation({ token: invitation.token }),
    ).toBeNull();
    expect(await visitor.canAccessTournament('cup')).toBe(true);
});

test('a failed mode update rolls its invitation invalidation back', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const before = await fixture.snapshot();

    await fixture.client.execute(
        "CREATE TRIGGER reject_mode BEFORE UPDATE OF joining_mode ON tournament BEGIN SELECT RAISE(ABORT, 'synthetic-private-mode-error'); END",
    );
    expect(
        await participant.v2.updateSettingsV2({
            tournamentId: 'cup',
            joiningMode: 'open',
        }),
    ).toMatchObject({ ok: false, code: 'PERSISTENCE_ERROR' });
    expect(await fixture.snapshot()).toEqual(before);
    expect(
        await participant.previewInvitation({ token: invitation.token }),
    ).not.toBeNull();
});

test('concurrent issuance leaves one committed valid link; subsequent changes close admission', async () => {
    const participant = await privateCup();
    const invitations = await Promise.all(
        Array.from({ length: 5 }, () =>
            participant.createInvitation({ tournamentId: 'cup' }),
        ),
    );
    const rows = await fixture.db.select().from(tournamentInvite);

    expect(rows).toHaveLength(1);
    expect(
        invitations.filter((invite) => invite.token === rows[0].token),
    ).toHaveLength(1);

    for (const invitation of invitations) {
        expect(
            Boolean(
                await participant.previewInvitation({
                    token: invitation.token,
                }),
            ),
        ).toBe(invitation.token === rows[0].token);
    }

    await participant.updateSettings({
        tournamentId: 'cup',
        joiningMode: 'open',
    });
    expect(
        await participant.v2.createInvitationV2({ tournamentId: 'cup' }),
    ).toMatchObject({ ok: false });
    expect(
        await fixture.asUser('bob').tournaments.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: rows[0].token,
        }),
    ).toMatchObject({ ok: false });
});

test('v1 creation is retired, exposes no new contract fields, and never writes', async () => {
    const before = await fixture.snapshot();
    const participant = fixture.asUser('alice').tournaments;

    expect(
        await participant.v1.createTournamentV1({
            name: 'Old',
            category: 'hockey',
            startDate: '2026-07-16T20:00',
        }),
    ).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await fixture.snapshot()).toEqual(before);
    expect(
        await participant.v1.getTournamentBySlugV1('fixture-cup'),
    ).not.toHaveProperty('joiningMode');
    expect(await fixture.db.select().from(tournamentParticipant)).toHaveLength(
        2,
    );
});

test('concurrent issue and mode-change cannot leave an invite for an open tournament', async () => {
    const participant = await privateCup();

    await Promise.all([
        participant.v2.createInvitationV2({ tournamentId: 'cup' }),
        participant.v2.updateSettingsV2({
            tournamentId: 'cup',
            joiningMode: 'open',
        }),
    ]);

    expect(
        await participant.getSettings({ tournamentId: 'cup' }),
    ).toMatchObject({ joiningMode: 'open', invitation: null });
    expect(await fixture.db.select().from(tournamentInvite)).toHaveLength(0);
});

test('concurrent admission and mode invalidation follow the actual committed SQL write order', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });

    await fixture.client.execute(
        'CREATE TABLE synthetic_write_order(sequence integer PRIMARY KEY AUTOINCREMENT, kind text NOT NULL)',
    );
    await fixture.client.execute(
        "CREATE TRIGGER record_join AFTER INSERT ON tournament_participant WHEN NEW.tournamentId='cup' BEGIN INSERT INTO synthetic_write_order(kind) VALUES ('join'); END",
    );
    await fixture.client.execute(
        "CREATE TRIGGER record_invalidate AFTER DELETE ON tournament_invite BEGIN INSERT INTO synthetic_write_order(kind) VALUES ('invalidate'); END",
    );

    const [joined] = await Promise.all([
        fixture.asUser('bob').tournaments.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: invitation.token,
        }),
        participant.v3.updateSettingsV3({
            tournamentId: 'cup',
            joiningMode: 'open',
        }),
    ]);
    const events = (
        await fixture.client.execute(
            'SELECT kind FROM synthetic_write_order ORDER BY sequence',
        )
    ).rows.map((row) => row.kind);

    expect(joined.ok).toBe(events[0] === 'join');
    expect(events).toEqual(joined.ok ? ['join', 'invalidate'] : ['invalidate']);
    expect(await fixture.db.select().from(tournamentInvite)).toHaveLength(0);
    expect(
        await fixture.asUser('outsider').tournaments.v2.joinInvitationV2({
            tournamentId: 'cup',
            token: invitation.token,
        }),
    ).toMatchObject({ ok: false });
});

test('failed rotation preserves the previously committed invitation', async () => {
    const participant = await privateCup();
    const invitation = await participant.createInvitation({
        tournamentId: 'cup',
    });
    const before = await fixture.snapshot();

    await fixture.client.execute(
        "CREATE TRIGGER reject_rotation BEFORE UPDATE OF token ON tournament_invite BEGIN SELECT RAISE(ABORT, 'synthetic-private-rotation-error'); END",
    );
    const result = await participant.v2.createInvitationV2({
        tournamentId: 'cup',
    });

    expect(result).toMatchObject({ ok: false, code: 'PERSISTENCE_ERROR' });
    expect(JSON.stringify(result)).not.toContain(
        'synthetic-private-rotation-error',
    );
    expect(await fixture.snapshot()).toEqual(before);
    expect(
        (await participant.getSettings({ tournamentId: 'cup' })).invitation,
    ).toEqual(invitation);
});
