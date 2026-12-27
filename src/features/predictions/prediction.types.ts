import type { PredictionMatch } from '@/features/matches/server';
import type { MatchV2 } from '@/features/matches/contracts/v2';
import type { Database } from '@/shared/server/database.types';
import type { predictions } from './schema';
import type { SubmitPredictionV2Input } from './contracts/v2';
import type { createPredictionRepository } from './repository';

export type Prediction = typeof predictions.$inferSelect;

export type SubmitPredictionInput = Omit<
    SubmitPredictionV2Input,
    'tournamentId'
>;

export type PredictionWrite = SubmitPredictionV2Input & {
    userId: string;
    now: number;
};

export type PredictionDependencies = {
    repository: ReturnType<typeof createPredictionRepository>;
    getUserId: () => Promise<string | null>;
    requireParticipant: (tournamentId: string) => Promise<string>;
    getMatch: (matchId: string) => Promise<PredictionMatch | null>;
    getMatches: (tournamentId: string, date: string) => Promise<MatchV2[]>;
    now: () => Date;
};

export type PredictionFixtureInput = Omit<
    PredictionDependencies,
    'repository'
> & {
    db: Database;
};
