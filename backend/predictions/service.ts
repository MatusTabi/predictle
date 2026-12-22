import 'server-only';

import { matchRepository } from '../matches/repository';
import { incrementParticipantTotalPredictions } from '../leaderboard/repository';
import { requireParticipant } from '@/features/tournaments/server';
import { createPredictionOperations } from './operations';
import { predictionRepository } from './repository';

export const { submitPrediction } = createPredictionOperations({
    repository: predictionRepository,
    getMatch: matchRepository.getById,
    requireParticipant,
    incrementCount: incrementParticipantTotalPredictions,
    now: () => new Date(),
});
