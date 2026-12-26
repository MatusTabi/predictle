import 'server-only';

import { auth } from '@/auth/auth';
import { getDatabase } from '@/shared/server/database';
import { createTournamentRepository } from './repository';
import { createTournamentOperations } from './operations';
import { createTournamentBoundaryV1 } from './boundary';
import { createTournamentBoundaryV2 } from './boundary-v2';
import { createTournamentBoundaryV3 } from './boundary-v3';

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
        v2: createTournamentBoundaryV2(operations, userId),
        v3: createTournamentBoundaryV3(operations),
    };
};
