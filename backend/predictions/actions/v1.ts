'use server';

import { revalidatePath } from 'next/cache';
import { submitPrediction } from '../service';
import { getMatchById } from '../../matches/service';
import { submitPredictionV1Schema } from '../contracts/v1';
import type { PredictionResultV1 } from '../contracts/v1';

export const submitPredictionV1 = async (
    input: unknown,
): Promise<PredictionResultV1> => {
    const parsed = submitPredictionV1Schema.safeParse(input);

    if (!parsed.success) {
        return {
            ok: false,
            message: 'Enter valid whole-number prediction scores.',
        };
    }

    let matchId: string;

    try {
        matchId = await submitPrediction(parsed.data);
    } catch {
        return {
            ok: false,
            message:
                'Unable to confirm the prediction. Refresh before retrying.',
        };
    }

    // Saving is confirmed. Neither a read nor revalidation can undo that outcome.
    let match: Awaited<ReturnType<typeof getMatchById>> = null;

    let refreshWarning = false;

    try {
        match = await getMatchById(matchId);
        refreshWarning = !match;
    } catch {
        refreshWarning = true;
    }

    try {
        revalidatePath('/tournament', 'layout');
    } catch {
        refreshWarning = true;
    }

    return {
        ok: true,
        data: { match },
        ...(refreshWarning ? { refreshWarning: true } : {}),
    };
};
