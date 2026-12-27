import 'server-only';

import { auth } from '@/auth/auth';
import { revalidatePath } from 'next/cache';
import { getDatabase } from '@/shared/server/database';
import {
    getPredictionMatch,
    getTournamentMatchesByDateV2,
} from '@/features/matches/server';
import { requireParticipant } from '@/features/tournaments/server';
import { createPredictionRepository } from './repository';
import { createPredictionOperations } from './operations';
import { createPredictionBoundaryV2 } from './boundary';

export const getPredictionFeature = () => {
    const operations = createPredictionOperations({
        repository: createPredictionRepository(getDatabase()),
        getUserId: async () => (await auth())?.user?.id ?? null,
        requireParticipant,
        getMatch: getPredictionMatch,
        getMatches: getTournamentMatchesByDateV2,
        now: () => new Date(),
    });

    return {
        operations,
        v2: createPredictionBoundaryV2({
            operations,
            revalidate: () => revalidatePath('/tournament', 'layout'),
        }),
    };
};
