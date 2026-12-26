import { identifierSchema } from '@/shared/validation';
import { addMatchInputSchema, matchResultInputSchema } from '../validation';

export const addTournamentMatchV1Schema = addMatchInputSchema
    .extend({ slug: identifierSchema })
    .strict();

export const endTournamentMatchV1Schema = matchResultInputSchema
    .extend({ slug: identifierSchema })
    .strict();

export type {
    AddMatchV1Input,
    EndMatchV1Input,
    MatchResultV1,
} from './v1.types';
