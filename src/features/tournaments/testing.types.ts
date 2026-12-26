import type { Database } from '@/shared/server/database.types';

export type TournamentFixtureInput = {
    db: Database;
    userId: string | null;
    now: () => Date;
    generateToken?: () => string;
};
