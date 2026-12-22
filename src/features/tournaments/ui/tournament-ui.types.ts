import type { ReactNode } from 'react';
import type {
    TournamentV1,
    TournamentDetailV1,
    TournamentsV1,
} from '../contracts/v1.types';

export type ActiveTournamentsProps = { tournaments: TournamentV1[] };

export type TournamentCardProps = { tournament: TournamentV1 };

export type TournamentAccessNoticeProps = { tournament: TournamentDetailV1 };

export type TournamentListProps = TournamentsV1 & { viewerId: string | null };

export type PredictionCalloutProps = { tournamentSlug: string };

export type TournamentDetailViewProps = {
    tournament: TournamentDetailV1;
    canAccess: boolean;
    leaderboard: ReactNode;
};
