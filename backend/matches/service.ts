import 'server-only';

import { auth } from '@/auth/auth';
import { tournamentOperations } from '../tournament/service';
import { matchRepository } from './repository';
import { createMatchOperations, disabledSportsDbSync } from './operations';

export const matchOperations = createMatchOperations({
    repository: matchRepository,
    getUserId: async () => (await auth())?.user?.id ?? null,
    now: () => new Date(),
    requireParticipant: tournamentOperations.requireParticipant,
    getTournamentBySlug: tournamentOperations.getTournamentBySlug,
});

export const syncMatchesFromSportsDb = disabledSportsDbSync;

export const {
    getAllMatches,
    getMatchesByDate,
    getMatchById,
    getTournamentMatchesByDate,
    getTournamentMatchesWithPredictions,
    getRecentUnendedTournamentMatches,
    addTournamentMatch,
    endTournamentMatch,
} = matchOperations;
