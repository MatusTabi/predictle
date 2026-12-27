import { createPredictionOperations } from './operations';
import { createPredictionRepository } from './repository';
import { createPredictionBoundaryV2 } from './boundary';
import type { PredictionFixtureInput } from './prediction.types';

export const createPredictionFixture = ({
    db,
    ...dependencies
}: PredictionFixtureInput) => {
    const operations = createPredictionOperations({
        ...dependencies,
        repository: createPredictionRepository(db),
    });

    return {
        ...operations,
        boundary: (revalidate: () => void = () => undefined) =>
            createPredictionBoundaryV2({ operations, revalidate }),
    };
};
