import type { matches } from './schema';
import type { createMatchRepository } from './repository';
import type {
    MatchDTO,
    TournamentMatchWithPredictionsDTO,
} from './contracts/v1.types';
import type { Prediction } from '@/db/schema/prediction';

export type Match = typeof matches.$inferSelect;

export type MatchStartState = 'upcoming' | 'started' | 'invalid';

export type MatchStatus = 'upcoming' | 'started' | 'closed' | 'unavailable';

export type MatchResultState = Pick<
    Match,
    'startsAt' | 'homeScore' | 'awayScore'
>;

export type MatchView = MatchDTO & {
    startsAt: string | null;
    status: MatchStatus;
};

export type PredictionBoardMatch = TournamentMatchWithPredictionsDTO & {
    startsAt: string | null;
    status: MatchStatus;
};

export type MatchWithUserPrediction = {
    match: Match;
    userPrediction: Prediction | null;
};

export type TournamentMatchPredictionRow = {
    match: Match;
    prediction: Prediction | null;
    user: { id: string; name: string | null } | null;
};

export type CreateTournamentMatchInput = Pick<
    Match,
    'tournamentId' | 'homeTeam' | 'awayTeam' | 'date' | 'time'
> & { startsAt: number };

export type EndTournamentMatchInput = {
    tournamentId: string;
    matchId: string;
    userId: string;
    cutoff: number;
    homeScore: number;
    awayScore: number;
};

export type MatchDependencies = {
    repository: ReturnType<typeof createMatchRepository>;
    getUserId: () => Promise<string | null>;
    now: () => Date;
    requireParticipant: (tournamentId: string) => Promise<string>;
    getTournamentBySlug: (
        slug: string,
    ) => Promise<{ id: string; slug: string } | null>;
};

export type PredictionMatch = Pick<
    Match,
    'id' | 'tournamentId' | 'startsAt' | 'homeScore' | 'awayScore'
>;
