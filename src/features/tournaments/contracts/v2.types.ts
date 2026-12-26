export type JoiningModeV2 = 'open' | 'invite-only';

export type CreateTournamentV2Input = {
    name: string;
    category: string;
    startDate: string;
    joiningMode?: JoiningModeV2;
};

export type TournamentV2 = {
    id: string;
    slug: string;
    title: string;
    category: string;
    isLive: boolean;
    startStatus: 'upcoming' | 'started' | 'invalid';
    players: number;
    joiningMode: JoiningModeV2;
};

export type TournamentDetailV2 = TournamentV2 & { startDate: string };

export type TournamentsV2 = {
    activeTournaments: TournamentV2[];
    availableTournaments: TournamentV2[];
};

export type TournamentInitialDataV2 = {
    viewerId: string | null;
    data: TournamentsV2;
};

export type InvitationV2 = { token: string; expiresAt: number };

export type TournamentSettingsV2 = {
    tournamentId: string;
    joiningMode: JoiningModeV2;
    invitation: InvitationV2 | null;
};

export type TournamentFailureV2 = {
    ok: false;
    code:
        | 'INVALID_INPUT'
        | 'UNAUTHENTICATED'
        | 'FORBIDDEN'
        | 'NOT_FOUND'
        | 'PERSISTENCE_ERROR';
    message: string;
    fieldErrors?: Partial<Record<keyof CreateTournamentV2Input, string>>;
};

export type TournamentResultV2<T> =
    | { ok: true; data: T; refreshWarning?: true }
    | TournamentFailureV2;

export type TournamentParticipantV2 = {
    id: string;
    userId: string;
    correctWinners: number | null;
    correctScores: number | null;
    totalPredictions: number | null;
    points: number | null;
    userName: string;
    rank: number;
};
