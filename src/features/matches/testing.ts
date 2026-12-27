import { createMatchOperations } from './operations';
import { createMatchRepository } from './repository';
import { createMatchBoundaryV2 } from './boundary';
import type { MatchFixtureInput } from './testing.types';

/** Supported fixture seam: no environment, singleton or framework imports. */
export const createMatchFixture = ({
    db,
    revalidate = () => {},
    ...context
}: MatchFixtureInput) => {
    const operations = createMatchOperations({
        ...context,
        repository: createMatchRepository(db),
    });

    return {
        ...operations,
        v2: createMatchBoundaryV2({ operations, revalidate }),
    };
};
