'use server';

import { revalidatePath } from 'next/cache';
import { submitPrediction } from './service';
import { getMatchById } from '../matches/service';
import type { SubmitPredictionInput } from './prediction.types';

export const submitPredictionAction = async (
    payload: SubmitPredictionInput,
) => {
    const matchId = await submitPrediction(payload);
    const match = await getMatchById(matchId);

    revalidatePath('/tournament', 'layout');

    return { success: true, match };
};
