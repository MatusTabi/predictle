// Supported connection-free fixture seam; never used by production callers.
import { createTournamentRepository } from './repository';
import { createTournamentOperations } from './operations';
import { createTournamentBoundaryV1 } from './boundary';
import { createTournamentBoundaryV2 } from './boundary-v2';
import { createTournamentBoundaryV3 } from './boundary-v3';
import type { TournamentFixtureInput } from './testing.types';

export const createTournamentFixture = ({
    db,
    userId,
    now,
    generateToken,
}: TournamentFixtureInput) => {
    const operations = createTournamentOperations({
        repository: createTournamentRepository(db),
        userId,
        now,
        generateToken,
    });

    return {
        ...operations,
        v1: createTournamentBoundaryV1(operations, userId),
        v2: createTournamentBoundaryV2(operations, userId),
        v3: createTournamentBoundaryV3(operations),
    };
};
