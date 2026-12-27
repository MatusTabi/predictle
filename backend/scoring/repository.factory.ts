import { and, eq, isNotNull } from 'drizzle-orm';
import { matches, predictions } from '@/db/schema';
import type { ScoringReader } from './scoring.types';

/** Existing scoring eligibility, separated only to verify the result-model bridge. */
export const createScoringRepository = (db: ScoringReader) => ({
    getScorablePredictions: () =>
        db
            .select({
                userId: predictions.userId,
                homePrediction: predictions.homeScore,
                awayPrediction: predictions.awayScore,
                homeScore: matches.homeScore,
                awayScore: matches.awayScore,
                tournamentId: matches.tournamentId,
            })
            .from(predictions)
            .innerJoin(matches, eq(predictions.matchId, matches.id))
            .where(
                and(
                    isNotNull(matches.tournamentId),
                    isNotNull(matches.homeScore),
                    isNotNull(matches.awayScore),
                ),
            ),
});
