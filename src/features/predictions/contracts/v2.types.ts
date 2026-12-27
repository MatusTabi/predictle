import type { MatchV2 } from '@/features/matches/contracts/v2';

export type SubmitPredictionV2Input = {
    tournamentId: string;
    matchId: string;
    homeScore: number;
    awayScore: number;
};

export type PredictionFailureCodeV2 =
    | 'validation'
    | 'unauthenticated'
    | 'forbidden'
    | 'locked'
    | 'unavailable'
    | 'unknown';

export type PredictionFailureV2 = {
    ok: false;
    code: PredictionFailureCodeV2;
    message: string;
    fieldErrors?: Partial<Record<keyof SubmitPredictionV2Input, string>>;
};

export type SavedPredictionV2 = SubmitPredictionV2Input & { viewerId: string };

export type PredictionResultV2 =
    | { ok: true; data: SavedPredictionV2; refreshWarning?: true }
    | PredictionFailureV2;

export type PredictionDayV2 = {
    viewerId: string;
    tournamentId: string;
    date: string;
    matches: MatchV2[];
};

export type PredictionDayResultV2 =
    | { ok: true; data: PredictionDayV2 }
    | PredictionFailureV2;
