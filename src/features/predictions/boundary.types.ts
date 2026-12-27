import type { createPredictionOperations } from './operations';

export type PredictionBoundaryDependencies = {
    operations: ReturnType<typeof createPredictionOperations>;
    revalidate: () => void;
};
