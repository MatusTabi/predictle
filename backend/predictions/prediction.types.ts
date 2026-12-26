import type { PredictionMatch } from '@/features/matches/server';
import type { RequireParticipant } from '../access/access.types';
import type { createPredictionRepository } from './repository.factory';

export type SubmitPredictionInput = {
    matchId: string;
    homeScore: number;
    awayScore: number;
};

export type PredictionDependencies = {
    repository: ReturnType<typeof createPredictionRepository>;
    getMatch: (matchId: string) => Promise<PredictionMatch | null>;
    requireParticipant: RequireParticipant;
    incrementCount: (userId: string, tournamentId: string) => Promise<unknown>;
    now: () => Date;
};
