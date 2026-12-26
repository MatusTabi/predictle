import type { Match, Prediction } from '@/db/schema';
import type { createMatchRepository } from './repository.factory';
import type { RequireParticipant, ServerContext } from '../access/access.types';

export type MatchWithUserPrediction = {
    match: Match;
    userPrediction: Prediction | null;
};

export type TournamentMatchPredictionRow = {
    match: Match;
    prediction: Prediction | null;
    user: { id: string; name: string | null } | null;
};

export type CreateTournamentMatchInput = {
    tournamentId: string;
    homeTeam: string;
    awayTeam: string;
    date: string;
    time: string;
};

export type EndTournamentMatchInput = {
    tournamentId: string;
    matchId: string;
    homeScore: number;
    awayScore: number;
};

export type MatchDependencies = ServerContext & {
    repository: ReturnType<typeof createMatchRepository>;
    requireParticipant: RequireParticipant;
    getTournamentBySlug: (
        slug: string,
    ) => Promise<{ id: string; slug: string } | null>;
};
