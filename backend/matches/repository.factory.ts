import { and, asc, desc, eq, exists, isNull, lt, lte, or } from 'drizzle-orm';
import {
    matches,
    predictions,
    tournamentParticipant,
    users,
} from '@/db/schema';
import type { Database } from '@/db/database.types';
import type {
    CreateTournamentMatchInput,
    EndTournamentMatchInput,
    MatchWithUserPrediction,
    TournamentMatchPredictionRow,
} from './match.types';

export const createMatchRepository = (db: Database) => ({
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
        date: string,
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
                    eq(matches.date, date),
                ),
            )
            .orderBy(asc(matches.date), asc(matches.time)),

    createTournamentMatch: async (input: CreateTournamentMatchInput) => {
        const [row] = await db
            .insert(matches)
            .values({
                ...input,
                externalId: crypto.randomUUID(),
                homeScore: null,
                awayScore: null,
            })
            .returning();

        return row;
    },

    getUnendedByTournamentBefore: (
        tournamentId: string,
        date: string,
        time: string,
    ) =>
        db
            .select()
            .from(matches)
            .where(
                and(
                    eq(matches.tournamentId, tournamentId),
                    or(
                        lt(matches.date, date),
                        and(eq(matches.date, date), lte(matches.time, time)),
                    ),
                    or(isNull(matches.homeScore), isNull(matches.awayScore)),
                ),
            )
            .orderBy(desc(matches.date), desc(matches.time)),

    setTournamentMatchScore: async ({
        tournamentId,
        matchId,
        homeScore,
        awayScore,
    }: EndTournamentMatchInput) => {
        const [row] = await db
            .update(matches)
            .set({ homeScore, awayScore })
            .where(
                and(
                    eq(matches.id, matchId),
                    eq(matches.tournamentId, tournamentId),
                ),
            )
            .returning();

        return row ?? null;
    },
});
