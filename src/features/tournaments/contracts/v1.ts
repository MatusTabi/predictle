import { z } from 'zod';
import {
    tournamentIdentifierSchema,
    tournamentInputSchema,
} from '../tournament.rules';

export const createTournamentV1Schema = tournamentInputSchema;

export const joinTournamentV1Schema = z.object({
    tournamentId: tournamentIdentifierSchema,
});

export type {
    CreateTournamentV1Input,
    JoinTournamentV1Input,
    TournamentV1,
    TournamentDetailV1,
    TournamentsV1,
    TournamentParticipantV1,
    TournamentFailureV1,
    TournamentResultV1,
    TournamentInitialDataV1,
} from './v1.types';
