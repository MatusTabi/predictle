// Supported connection-free fixture seam; never used by production callers.
import { createTournamentRepository } from './repository';
import { createTournamentOperations } from './operations';
import { createTournamentBoundaryV1 } from './boundary';
import type { TournamentFixtureInput } from './testing.types';

export const createTournamentFixture = ({
    db,
    userId,
    now,
}: TournamentFixtureInput) => {
    const operations = createTournamentOperations({
        repository: createTournamentRepository(db),
        userId,
        now,
    });

    return {
        ...operations,
        v1: createTournamentBoundaryV1(operations, userId),
    };
};
