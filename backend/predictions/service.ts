import 'server-only';

import { getPredictionMatch } from '@/features/matches/server';
import { incrementParticipantTotalPredictions } from '../leaderboard/repository';
import { requireParticipant } from '@/features/tournaments/server';
import { createPredictionOperations } from './operations';
import { predictionRepository } from './repository';

export const { submitPrediction } = createPredictionOperations({
    repository: predictionRepository,
    getMatch: getPredictionMatch,
    requireParticipant,
    incrementCount: incrementParticipantTotalPredictions,
    now: () => new Date(),
});
