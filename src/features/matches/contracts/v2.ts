import { z } from 'zod';
import {
    formScoreSchema,
    identifierSchema,
    localDateTimeSchema,
} from '@/shared/validation';
import { bratislavaLocalToInstant } from '../policy';

export const createMatchV2Schema = z
    .object({
        slug: identifierSchema,
        homeTeam: z.string().trim().min(1, 'Enter the home team.').max(100),
        awayTeam: z.string().trim().min(1, 'Enter the away team.').max(100),
        startsAtLocal: localDateTimeSchema.refine((value) => {
            try {
                bratislavaLocalToInstant(value);

                return true;
            } catch {
                return false;
            }
        }, 'Enter an unambiguous Bratislava date and time.'),
    })
    .strict();

export const endMatchV2Schema = z
    .object({
        slug: identifierSchema,
        matchId: identifierSchema,
        homeScore: formScoreSchema,
        awayScore: formScoreSchema,
    })
    .strict();

export type {
    CreateMatchV2Input,
    EndMatchV2Input,
    MatchV2,
    MatchDayV2,
    MatchMutationV2,
} from './v2.types';
