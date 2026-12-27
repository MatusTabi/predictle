'use server';

import { getPredictionFeature } from '../runtime';
import type { PredictionResultV2 } from '../contracts/v2';
import { predictionFailure } from '../errors';

export const submitPredictionV2 = async (
    payload: unknown,
): Promise<PredictionResultV2> => {
    try {
        return await getPredictionFeature().v2.submit(payload);
    } catch (error) {
        return predictionFailure(error);
    }
};
