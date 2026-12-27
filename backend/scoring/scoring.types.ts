import type { Database } from '@/shared/server/database.types';

export type ScoringReader = Pick<Database, 'select'>;

export type Score = {
    homeScore: number;
    awayScore: number;
};

export type ParticipantStats = {
    correctWinners: number;
    correctScores: number;
    points: number;
};
