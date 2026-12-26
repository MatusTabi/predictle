import type { MatchDTO } from '../../matches/types';

export type SubmitPredictionV1Input = {
    matchId: string;
    homeScore: number;
    awayScore: number;
};

export type PredictionResultV1 =
    | { ok: true; data: { match: MatchDTO | null }; refreshWarning?: true }
    | { ok: false; message: string };
