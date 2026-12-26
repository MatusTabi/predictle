'use server';

import { signIn } from '@/auth/auth';
import { getTournamentFeature } from '../runtime';
import {
    retiredInvitationRevocation,
    safeTournamentResultV2,
} from '../boundary-v2';
import { runTournamentMutation as mutate } from '../mutation';
import { invitationReferenceSchema, invitationPath } from '../invitation.rules';
import type { TournamentResultV2 } from '../contracts/v2.types';

export const getTournamentsV2 = async () => {
    const resolved = await safeTournamentResultV2(getTournamentFeature);

    return resolved.ok ? resolved.data.v2.getTournamentsV2() : resolved;
};

export const createTournamentV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.createTournamentV2(input));

export const joinTournamentV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.joinTournamentV2(input));

export const updateTournamentSettingsV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.updateSettingsV2(input));

export const createInvitationV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.createInvitationV2(input));

/** @deprecated Standalone revocation is retired; old clients must refresh. */
export const revokeInvitationV2 = async (input: unknown) => {
    void input;

    return retiredInvitationRevocation();
};

export const joinInvitationV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.joinInvitationV2(input));

export const signInForInvitationV2 = async (
    input: unknown,
): Promise<TournamentResultV2<{ success: boolean }>> => {
    const parsed = invitationReferenceSchema.safeParse(input);

    if (!parsed.success) {
        return {
            ok: false,
            code: 'NOT_FOUND',
            message:
                'Invitation unavailable. Ask a participant for a new link.',
        };
    }

    const resolved = await safeTournamentResultV2(async () =>
        (await getTournamentFeature()).v2.previewInvitationV2(parsed.data),
    );

    if (!resolved.ok) {
        return resolved;
    }

    if (!resolved.data) {
        return {
            ok: false,
            code: 'NOT_FOUND',
            message:
                'Invitation unavailable. Ask a participant for a new link.',
        };
    }

    // Auth.js redirects by throwing; do not swallow its framework control flow.
    await signIn('google', { redirectTo: invitationPath(parsed.data.token) });

    return { ok: true, data: { success: true } };
};
