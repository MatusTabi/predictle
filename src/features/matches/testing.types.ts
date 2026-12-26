import type { Database } from '@/shared/server/database.types';
import type { MatchDependencies } from './match.types';

export type MatchFixtureInput = Omit<MatchDependencies, 'repository'> & {
    db: Database;
    revalidate?: (slug: string) => void;
};
