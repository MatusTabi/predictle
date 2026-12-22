import 'server-only';

import { auth } from '@/auth/auth';
import { getDatabase } from '@/shared/server/database';
import { createTournamentRepository } from './repository';
import { createTournamentOperations } from './operations';
import { createTournamentBoundaryV1 } from './boundary';

export const getTournamentFeature = async () => {
    const userId = (await auth())?.user?.id ?? null;

    const operations = createTournamentOperations({
        repository: createTournamentRepository(getDatabase()),
        userId,
        now: () => new Date(),
    });

    return {
        userId,
        operations,
        v1: createTournamentBoundaryV1(operations, userId),
    };
};
