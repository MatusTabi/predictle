import { and, eq, exists, gt, isNull, sql } from 'drizzle-orm';
import { matches } from '@/features/matches/schema';
import { tournamentParticipant } from '@/features/tournaments/schema';
import type { Database } from '@/shared/server/database.types';
import { predictions } from './schema';
import type { PredictionWrite } from './prediction.types';

export const createPredictionRepository = (db: Database) => ({
    save: async (input: PredictionWrite) => {
        const { userId, tournamentId, matchId, homeScore, awayScore, now } =
            input;

        const participant = and(
            eq(tournamentParticipant.userId, userId),
            eq(tournamentParticipant.tournamentId, tournamentId),
        );

        const eligible = and(
            eq(matches.id, matchId),
            eq(matches.tournamentId, tournamentId),
            gt(matches.startsAt, now),
            sql`typeof(${matches.startsAt}) = 'integer' AND ${matches.startsAt} BETWEEN -8640000000000000 AND 8640000000000000`,
            isNull(matches.homeScore),
            isNull(matches.awayScore),
            exists(
                db
                    .select({ id: tournamentParticipant.id })
                    .from(tournamentParticipant)
                    .where(participant),
            ),
        );

        const [saved] = await db.batch([
            db
                .insert(predictions)
                .select(
                    db
                        .select({
                            id: sql<string>`${crypto.randomUUID()}`.as('id'),
                            userId: sql<string>`${userId}`.as('userId'),
                            matchId: matches.id,
                            homeScore: sql<number>`${homeScore}`.as(
                                'homeScore',
                            ),
                            awayScore: sql<number>`${awayScore}`.as(
                                'awayScore',
                            ),
                            createdAt:
                                sql<string>`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`.as(
                                    'createdAt',
                                ),
                        })
                        .from(matches)
                        .where(eligible),
                )
                .onConflictDoUpdate({
                    target: [predictions.userId, predictions.matchId],
                    set: { homeScore, awayScore },
                })
                .returning({ id: predictions.id }),
            db
                .update(tournamentParticipant)
                .set({
                    totalPredictions: sql<number>`(
                    select count(*) from ${predictions}
                    inner join ${matches} on ${matches.id} = ${predictions.matchId}
                    where ${predictions.userId} = ${userId}
                    and ${matches.tournamentId} = ${tournamentId}
                )`,
                })
                .where(
                    and(
                        participant,
                        exists(
                            db
                                .select({ id: matches.id })
                                .from(matches)
                                .where(eligible),
                        ),
                    ),
                ),
        ]);

        return saved[0] ?? null;
    },
});
