import { z } from 'zod';
import { identifierSchema, scoreSchema } from '@/shared/validation';

export const predictionInputSchema = z.object({
    matchId: identifierSchema,
    homeScore: scoreSchema,
    awayScore: scoreSchema,
});
