import { predictionInputSchema } from '../validation';

export const submitPredictionV1Schema = predictionInputSchema.strict();

export type { SubmitPredictionV1Input, PredictionResultV1 } from './v1.types';
