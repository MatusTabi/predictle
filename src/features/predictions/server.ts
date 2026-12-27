import 'server-only';

import { getPredictionFeature } from './runtime';
import { PredictionError, predictionFailure } from './errors';
import type { PredictionDayResultV2 } from './contracts/v2';

export const getPredictionDayV2 = async (
    tournamentId: string,
    date: string,
): Promise<PredictionDayResultV2> => {
    try {
        return await getPredictionFeature().v2.getDay({ tournamentId, date });
    } catch (error) {
        return predictionFailure(error);
    }
};

// Old v1 adapters retain their shape but share the atomic operation.
export const submitPredictionLegacyV1 = async (payload: unknown) => {
    try {
        return await getPredictionFeature().operations.submitPrediction(
            payload,
        );
    } catch (error) {
        throw error instanceof PredictionError
            ? error
            : new PredictionError('unknown');
    }
};
