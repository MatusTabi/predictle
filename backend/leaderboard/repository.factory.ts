import { and, eq, sql } from 'drizzle-orm';
import { tournamentParticipant } from '@/db/schema';
import type { Database } from '@/db/database.types';

export const createLeaderboardRepository = (db: Database) => ({
    incrementParticipantTotalPredictions: (
        userId: string,
        tournamentId: string,
    ) =>
        db
            .update(tournamentParticipant)
            .set({
                totalPredictions: sql`${tournamentParticipant.totalPredictions} + 1`,
            })
            .where(
                and(
                    eq(tournamentParticipant.userId, userId),
                    eq(tournamentParticipant.tournamentId, tournamentId),
                ),
            ),
});
