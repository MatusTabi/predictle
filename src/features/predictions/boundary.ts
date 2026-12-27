import { z } from 'zod';
import { submitPredictionV2Schema } from './contracts/v2';
import type {
    PredictionDayResultV2,
    PredictionResultV2,
    SavedPredictionV2,
} from './contracts/v2';
import type { PredictionBoundaryDependencies } from './boundary.types';
import { predictionFailure } from './errors';

export const createPredictionBoundaryV2 = ({
    operations,
    revalidate,
}: PredictionBoundaryDependencies) => ({
    submit: async (payload: unknown): Promise<PredictionResultV2> => {
        const parsed = submitPredictionV2Schema.safeParse(payload);

        if (!parsed.success) {
            const fields = z.flattenError(parsed.error).fieldErrors;

            return {
                ok: false,
                code: 'validation',
                message: 'Enter valid whole-number prediction scores.',
                fieldErrors: {
                    tournamentId: fields.tournamentId?.[0],
                    matchId: fields.matchId?.[0],
                    homeScore: fields.homeScore?.[0],
                    awayScore: fields.awayScore?.[0],
                },
            };
        }

        let data: SavedPredictionV2;

        try {
            data = await operations.submitPredictionV2(parsed.data);
        } catch (error) {
            return predictionFailure(error);
        }

        try {
            revalidate();

            return { ok: true, data };
        } catch {
            return { ok: true, data, refreshWarning: true };
        }
    },

    getDay: async (payload: unknown): Promise<PredictionDayResultV2> => {
        try {
            return { ok: true, data: await operations.getDayV2(payload) };
        } catch (error) {
            return predictionFailure(error);
        }
    },
});
