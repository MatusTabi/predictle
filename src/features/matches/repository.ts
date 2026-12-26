import { and, asc, desc, eq, exists, gte, isNull, lt, lte } from 'drizzle-orm';
import { predictions, users } from '@/db/schema';
import { tournamentParticipant } from '@/features/tournaments/schema';
import { matches } from './schema';
import type { Database } from '@/shared/server/database.types';
import type {
    CreateTournamentMatchInput,
    EndTournamentMatchInput,
    MatchWithUserPrediction,
    TournamentMatchPredictionRow,
} from './match.types';

export const createMatchRepository = (db: Database) => ({
    getUnbackfilledByTournament: async (tournamentId: string) => {
        const [row] = await db
            .select({ id: matches.id })
            .from(matches)
            .where(
                and(
                    eq(matches.tournamentId, tournamentId),
                    isNull(matches.startsAt),
                ),
            )
            .limit(1);

        return row ?? null;
    },

    getById: async (matchId: string) => {
        const [row] = await db
            .select()
            .from(matches)
            .where(eq(matches.id, matchId))
            .limit(1);

        return row ?? null;
    },

    getAllWithUserPrediction: async (
        userId: string,
    ): Promise<MatchWithUserPrediction[]> =>
        db
            .select({ match: matches, userPrediction: predictions })
            .from(matches)
            .innerJoin(
                tournamentParticipant,
                and(
                    eq(
                        tournamentParticipant.tournamentId,
                        matches.tournamentId,
                    ),
                    eq(tournamentParticipant.userId, userId),
                ),
            )
            .leftJoin(
                predictions,
                and(
                    eq(predictions.matchId, matches.id),
                    eq(predictions.userId, userId),
                ),
            ),

    getByIdWithUserPrediction: async (userId: string, matchId: string) => {
        const [row] = await db
            .select({ match: matches, userPrediction: predictions })
            .from(matches)
            .innerJoin(
                tournamentParticipant,
                and(
                    eq(
                        tournamentParticipant.tournamentId,
                        matches.tournamentId,
                    ),
                    eq(tournamentParticipant.userId, userId),
                ),
            )
            .leftJoin(
                predictions,
                and(
                    eq(predictions.matchId, matches.id),
                    eq(predictions.userId, userId),
                ),
            )
            .where(eq(matches.id, matchId))
            .limit(1);

        return row ?? null;
    },

    getByTournamentWithPredictions: async (
        tournamentId: string,
        from: number,
        until: number,
    ): Promise<TournamentMatchPredictionRow[]> =>
        db
            .select({
                match: matches,
                prediction: predictions,
                user: { id: users.id, name: users.name },
            })
            .from(matches)
            .leftJoin(
                predictions,
                and(
                    eq(predictions.matchId, matches.id),
                    exists(
                        db
                            .select({ id: tournamentParticipant.id })
                            .from(tournamentParticipant)
                            .where(
                                and(
                                    eq(
                                        tournamentParticipant.userId,
                                        predictions.userId,
                                    ),
                                    eq(
                                        tournamentParticipant.tournamentId,
                                        matches.tournamentId,
                                    ),
                                ),
                            ),
                    ),
                ),
            )
            .leftJoin(users, eq(predictions.userId, users.id))
            .where(
                and(
                    eq(matches.tournamentId, tournamentId),
                    gte(matches.startsAt, from),
                    lt(matches.startsAt, until),
                ),
            )
            .orderBy(asc(matches.startsAt), asc(matches.id)),

    createTournamentMatch: async (input: CreateTournamentMatchInput) => {
        const [row] = await db
            .insert(matches)
            .values({
                ...input,
                homeScore: null,
                awayScore: null,
            })
            .returning();

        return row;
    },

    getUnendedByTournamentBefore: (tournamentId: string, cutoff: number) =>
        db
            .select()
            .from(matches)
            .where(
                and(
                    eq(matches.tournamentId, tournamentId),
                    lte(matches.startsAt, cutoff),
                    isNull(matches.homeScore),
                    isNull(matches.awayScore),
                ),
            )
            .orderBy(desc(matches.startsAt), asc(matches.id)),

    setTournamentMatchScore: async ({
        tournamentId,
        matchId,
        homeScore,
        awayScore,
        userId,
        cutoff,
    }: EndTournamentMatchInput) => {
        const [row] = await db
            .update(matches)
            .set({ homeScore, awayScore })
            .where(
                and(
                    eq(matches.id, matchId),
                    eq(matches.tournamentId, tournamentId),
                    lte(matches.startsAt, cutoff),
                    isNull(matches.homeScore),
                    isNull(matches.awayScore),
                    exists(
                        db
                            .select({ id: tournamentParticipant.id })
                            .from(tournamentParticipant)
                            .where(
                                and(
                                    eq(
                                        tournamentParticipant.tournamentId,
                                        tournamentId,
                                    ),
                                    eq(tournamentParticipant.userId, userId),
                                ),
                            ),
                    ),
                ),
            )
            .returning();

        return row ?? null;
    },
});
