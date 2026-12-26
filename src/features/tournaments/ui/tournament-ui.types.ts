import type { ReactNode } from 'react';
import type {
    TournamentV2,
    TournamentDetailV2,
    TournamentsV2,
    TournamentSettingsV2,
} from '../contracts/v2.types';

export type ActiveTournamentsProps = { tournaments: TournamentV2[] };

export type TournamentCardProps = { tournament: TournamentV2 };

export type TournamentAccessNoticeProps = { tournament: TournamentDetailV2 };

export type TournamentListProps = TournamentsV2 & { viewerId: string | null };

export type PredictionCalloutProps = { tournamentSlug: string };

export type TournamentDetailViewProps = {
    tournament: TournamentDetailV2;
    canAccess: boolean;
    leaderboard: ReactNode;
};

export type TournamentSettingsProps = {
    tournament: TournamentDetailV2;
    settings: TournamentSettingsV2;
};

export type InvitationViewProps = {
    token: string;
    tournament: TournamentDetailV2 | null;
    signedIn: boolean;
    isParticipant: boolean;
};
