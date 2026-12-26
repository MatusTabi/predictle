'use server';

import { getMatchFeature } from '../runtime';
import type { MatchMutationV2 } from '../contracts/v2';

export const createTournamentMatchV2 = async (
    input: unknown,
): Promise<MatchMutationV2> => {
    try {
        return await getMatchFeature().v2.create(input);
    } catch {
        return {
            ok: false,
            message: 'Unable to save the match. Refresh before retrying.',
        };
    }
};

export const endTournamentMatchV2 = async (
    input: unknown,
): Promise<MatchMutationV2> => {
    try {
        return await getMatchFeature().v2.end(input);
    } catch {
        return {
            ok: false,
            message:
                'Unable to save the final result. Refresh before retrying.',
        };
    }
};
