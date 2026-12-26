import 'server-only';

// Guarded compatibility adapters; canonical implementation lives in the slice.
export {
    getAllMatchesV1 as getAllMatches,
    getMatchesByDateV1 as getMatchesByDate,
    getMatchByIdV1 as getMatchById,
    getMatchesForPredictionDayV1 as getTournamentMatchesByDate,
    getTournamentMatchesWithPredictionsV1 as getTournamentMatchesWithPredictions,
    getReadyTournamentMatchesV1 as getRecentUnendedTournamentMatches,
    addMatchLegacyV1 as addTournamentMatch,
    endMatchLegacyV1 as endTournamentMatch,
} from '@/features/matches/server';
