import 'server-only';

import { db } from '@/db';
import { createLeaderboardRepository } from './repository.factory';

export const { incrementParticipantTotalPredictions } =
    createLeaderboardRepository(db);
