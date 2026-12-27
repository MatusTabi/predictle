import { submitPredictionV2Schema } from '@/features/predictions/contracts/v2';

export const submitPredictionV1Schema = submitPredictionV2Schema.omit({
    tournamentId: true,
});

export type { SubmitPredictionV1Input, PredictionResultV1 } from './v1.types';
