import { expect, test } from 'bun:test';
import {
    createTournamentInputSchema,
    generateInvitationToken,
    invitationJoinSchema,
    invitationLifetimeMs,
    invitationPath,
    invitationTokenSchema,
    isInvitationActive,
    tournamentSettingsSchema,
} from '@/features/tournaments/invitation.rules';

test('new creation defaults to invite-only and only known joining modes are valid', () => {
    const input = {
        name: 'Cup',
        category: 'football',
        startDate: '2026-07-16T20:00',
    };

    expect(createTournamentInputSchema.parse(input).joiningMode).toBe(
        'invite-only',
    );
    expect(
        createTournamentInputSchema.parse({ ...input, joiningMode: 'open' })
            .joiningMode,
    ).toBe('open');
    expect(
        createTournamentInputSchema.safeParse({
            ...input,
            joiningMode: 'secret',
        }).success,
    ).toBe(false);
    expect(
        tournamentSettingsSchema.safeParse({
            tournamentId: 'cup',
            joiningMode: 'open',
            userId: 'alice',
        }).success,
    ).toBe(false);
});

test('one-hour expiration rejects the exact boundary without depending on timezone', () => {
    const issued = Date.parse('2026-10-25T00:30:00Z');
    const expires = issued + invitationLifetimeMs;

    expect(expires - issued).toBe(3_600_000);
    expect(isInvitationActive(expires, new Date(expires - 1))).toBe(true);
    expect(isInvitationActive(expires, new Date(expires))).toBe(false);
    expect(isInvitationActive(expires, new Date(expires + 1))).toBe(false);
    expect(isInvitationActive(expires, new Date('invalid'))).toBe(false);
});

test('tokens and fixed return paths reject arbitrary URL/redirect input', () => {
    const token = generateInvitationToken();

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(invitationPath(token)).toBe(`/invite/${token}`);

    for (const invalid of [
        '',
        'a'.repeat(63),
        'a'.repeat(65),
        'https://example.invalid',
        '../cup',
        'G'.repeat(64),
    ]) {
        expect(invitationTokenSchema.safeParse(invalid).success).toBe(false);
        expect(() => invitationPath(invalid)).toThrow();
    }

    expect(
        invitationJoinSchema.safeParse({
            tournamentId: 'cup',
            token,
            expiresAt: 999,
        }).success,
    ).toBe(false);
});
