import { and, eq } from 'drizzle-orm';
import { predictions } from '@/db/schema';
import type { Database } from '@/db/database.types';
import type { PredictionRequestDTO } from './types';

export const createPredictionRepository = (db: Database) => ({
    createPrediction: (prediction: PredictionRequestDTO) =>
        db.insert(predictions).values(prediction),

    getPredictionByUserAndMatch: async (userId: string, matchId: string) => {
        const [row] = await db
            .select()
            .from(predictions)
            .where(
                and(
                    eq(predictions.userId, userId),
                    eq(predictions.matchId, matchId),
                ),
            )
            .limit(1);

        return row ?? null;
    },

    updatePrediction: ({
        userId,
        matchId,
        homeScore,
        awayScore,
    }: PredictionRequestDTO) =>
        db
            .update(predictions)
            .set({ homeScore, awayScore })
            .where(
                and(
                    eq(predictions.userId, userId),
                    eq(predictions.matchId, matchId),
                ),
            ),
});
