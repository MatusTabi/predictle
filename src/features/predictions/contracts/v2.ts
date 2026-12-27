import { z } from 'zod';
import { dateSchema, identifierSchema, scoreSchema } from '@/shared/validation';

export const submitPredictionV2Schema = z.strictObject({
    tournamentId: identifierSchema,
    matchId: identifierSchema,
    homeScore: scoreSchema,
    awayScore: scoreSchema,
});

export const predictionDayV2Schema = z.strictObject({
    tournamentId: identifierSchema,
    date: dateSchema,
});

export type {
    SubmitPredictionV2Input,
    PredictionFailureCodeV2,
    PredictionFailureV2,
    SavedPredictionV2,
    PredictionResultV2,
    PredictionDayV2,
    PredictionDayResultV2,
} from './v2.types';
