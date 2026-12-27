import type { MatchStatus } from '../match.types';
import type { MatchDTO, TournamentMatchWithPredictionsDTO } from './v1.types';

export type CreateMatchV2Input = {
    slug: string;
    homeTeam: string;
    awayTeam: string;
    startsAtLocal: string;
};

export type EndMatchV2Input = {
    slug: string;
    matchId: string;
    homeScore: string;
    awayScore: string;
};

export type MatchV2 = Omit<MatchDTO, 'externalId'> & {
    startsAt: string | null;
    status: MatchStatus;
};

export type PredictionBoardMatchV2 = Omit<
    TournamentMatchWithPredictionsDTO,
    'externalId'
> & {
    startsAt: string | null;
    status: MatchStatus;
};

export type MatchDayV2 = { date: string; matches: PredictionBoardMatchV2[] };

export type MatchMutationV2 =
    | { ok: true; data: { slug: string }; refreshWarning?: true }
    | {
          ok: false;
          message: string;
          fieldErrors?: Partial<
              Record<keyof CreateMatchV2Input | keyof EndMatchV2Input, string>
          >;
      };
