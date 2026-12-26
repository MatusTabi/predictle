import { z } from 'zod';
import {
    formScoreSchema,
    identifierSchema,
    localDateTimeSchema,
} from '@/shared/validation';

export const addMatchInputSchema = z.object({
    homeTeam: z.string().trim().min(1, 'Enter the home team.').max(100),
    awayTeam: z.string().trim().min(1, 'Enter the away team.').max(100),
    startsAt: localDateTimeSchema,
});

export const matchResultInputSchema = z.object({
    matchId: identifierSchema,
    homeScore: formScoreSchema,
    awayScore: formScoreSchema,
});
