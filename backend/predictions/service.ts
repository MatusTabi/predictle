import 'server-only';

import { matchRepository } from '../matches/repository';
import { incrementParticipantTotalPredictions } from '../leaderboard/repository';
import { tournamentOperations } from '../tournament/service';
import { createPredictionOperations } from './operations';
import { predictionRepository } from './repository';

export const { submitPrediction } = createPredictionOperations({
    repository: predictionRepository,
    getMatch: matchRepository.getById,
    requireParticipant: tournamentOperations.requireParticipant,
    incrementCount: incrementParticipantTotalPredictions,
    now: () => new Date(),
});
