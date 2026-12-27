import type { createMatchOperations } from './operations';

export type MatchBoundaryDependencies = {
    operations: ReturnType<typeof createMatchOperations>;
    revalidate: (slug: string) => void;
};
