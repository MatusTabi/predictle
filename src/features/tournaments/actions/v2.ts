'use server';

import { revalidatePath } from 'next/cache';
import { signIn } from '@/auth/auth';
import { getTournamentFeature } from '../runtime';
import { safeTournamentResultV2 } from '../boundary-v2';
import { invitationReferenceSchema, invitationPath } from '../invitation.rules';
import type { TournamentResultV2 } from '../contracts/v2.types';

const mutate = async <T>(
    operation: (
        feature: Awaited<ReturnType<typeof getTournamentFeature>>,
    ) => Promise<TournamentResultV2<T>>,
): Promise<TournamentResultV2<T>> => {
    const resolved = await safeTournamentResultV2(getTournamentFeature);

    if (!resolved.ok) {
        return resolved;
    }

    const result = await operation(resolved.data);

    if (result.ok) {
        revalidatePath('/tournament', 'layout');
    }

    return result;
};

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

export const revokeInvitationV2 = async (input: unknown) =>
    mutate((feature) => feature.v2.revokeInvitationV2(input));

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
