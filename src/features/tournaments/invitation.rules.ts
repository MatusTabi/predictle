import { z } from 'zod';
import {
    tournamentIdentifierSchema,
    tournamentInputSchema,
} from './tournament.rules';

export const invitationLifetimeMs = 3_600_000;

export const joiningModeSchema = z.enum(['open', 'invite-only']);

export const createTournamentInputSchema = tournamentInputSchema.extend({
    joiningMode: joiningModeSchema.default('invite-only'),
});

export const invitationTokenSchema = z
    .string()
    .regex(/^[a-f0-9]{64}$/, 'Invalid invitation.');

export const tournamentReferenceSchema = z
    .object({ tournamentId: tournamentIdentifierSchema })
    .strict();

export const tournamentSettingsSchema = tournamentReferenceSchema.extend({
    joiningMode: joiningModeSchema,
});

export const invitationReferenceSchema = z
    .object({ token: invitationTokenSchema })
    .strict();

export const invitationJoinSchema = tournamentReferenceSchema.extend({
    token: invitationTokenSchema,
});

export const invitationPath = (token: string) =>
    `/invite/${invitationTokenSchema.parse(token)}`;

export const generateInvitationToken = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));

    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
        '',
    );
};

export const isInvitationActive = (expiresAt: number, now: Date) =>
    Number.isFinite(now.getTime()) && now.getTime() < expiresAt;
