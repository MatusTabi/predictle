import { z } from 'zod';
import {
    identifierSchema,
    parseInput,
    scoreSchema,
    withSafePersistenceErrors,
} from '../access/validation';
import { getMatchStartState } from '../matches/start-time';
import type { PredictionDependencies } from './prediction.types';

const predictionSchema = z.object({
    matchId: identifierSchema,
    homeScore: scoreSchema,
    awayScore: scoreSchema,
});

export const createPredictionOperations = ({
    repository,
    getMatch,
    requireParticipant,
    incrementCount,
    now,
}: PredictionDependencies) => ({
    submitPrediction: async (payload: unknown) => {
        const input = parseInput(predictionSchema, payload);
        const match = await getMatch(input.matchId);

        if (!match?.tournamentId) {
            throw new Error('Match not found in an accessible tournament.');
        }

        const userId = await requireParticipant(match.tournamentId);
        const tournamentId = match.tournamentId;
        const existing = await repository.getPredictionByUserAndMatch(
            userId,
            match.id,
        );
        const state = getMatchStartState(match.date, match.time, now());

        if (state !== 'upcoming') {
            throw new Error(
                state === 'started'
                    ? 'Match has already started.'
                    : 'Match start time is unavailable.',
            );
        }

        await withSafePersistenceErrors(async () => {
            const prediction = { ...input, userId };

            if (existing) {
                await repository.updatePrediction(prediction);
            } else {
                await repository.createPrediction(prediction);
                await incrementCount(userId, tournamentId);
            }
        });

        return input.matchId;
    },
});
