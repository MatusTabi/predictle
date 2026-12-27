import type { z } from 'zod';
import type {
    addTournamentMatchV1Schema,
    endTournamentMatchV1Schema,
} from './v1';

export type AddMatchV1Input = z.input<typeof addTournamentMatchV1Schema>;

export type EndMatchV1Input = z.input<typeof endTournamentMatchV1Schema>;

export type MatchResultV1 =
    | { ok: true; data: { slug: string }; refreshWarning?: true }
    | {
          ok: false;
          message: string;
          fieldErrors?: Partial<
              Record<keyof AddMatchV1Input | keyof EndMatchV1Input, string>
          >;
      };

export type MatchDTO = {
    id: string;
    externalId: string;

    homeTeam: string;
    awayTeam: string;
    homeScore: number | null;
    awayScore: number | null;

    startTime: string;
    date: string;

    hasEnded: boolean;
    hasStarted: boolean;
    isLive: boolean;
    predicted: boolean;

    userPrediction?: {
        homeScore: number;
        awayScore: number;
    };
};

export type TournamentMatchPredictionDTO = {
    userId: string;
    userName: string;
    homeScore: number;
    awayScore: number;
};

export type TournamentMatchWithPredictionsDTO = {
    id: string;
    externalId: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: number | null;
    awayScore: number | null;
    startTime: string;
    date: string;
    hasEnded: boolean;
    predictionsVisible: boolean;
    predictions: TournamentMatchPredictionDTO[];
};

export type TournamentMatchesByDayDTO = {
    date: string;
    matches: TournamentMatchWithPredictionsDTO[];
};
