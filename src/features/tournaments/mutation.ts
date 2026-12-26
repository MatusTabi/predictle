import 'server-only';

import { revalidatePath } from 'next/cache';
import { getTournamentFeature } from './runtime';
import { safeTournamentResultV2 } from './boundary-v2';
import type { TournamentResultV2 } from './contracts/v2.types';

export const runTournamentMutation = async <T>(
    operation: (
        feature: Awaited<ReturnType<typeof getTournamentFeature>>,
    ) => Promise<TournamentResultV2<T>>,
): Promise<TournamentResultV2<T>> => {
    const resolved = await safeTournamentResultV2(getTournamentFeature);

    if (!resolved.ok) {
        return resolved;
    }

    const result = await operation(resolved.data);

    if (!result.ok) {
        return result;
    }

    // The operation has committed. Cache failure must not discard that outcome.
    try {
        revalidatePath('/tournament', 'layout');

        return result;
    } catch {
        return { ...result, refreshWarning: true };
    }
};
