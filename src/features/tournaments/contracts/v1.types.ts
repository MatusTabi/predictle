export type CreateTournamentV1Input = {
    name: string;
    category: string;
    startDate: string;
};

export type JoinTournamentV1Input = { tournamentId: string };

export type TournamentV1 = {
    id: string;
    slug: string;
    title: string;
    category: string;
    isLive: boolean;
    startStatus: 'upcoming' | 'started' | 'invalid';
    players: number;
};

export type TournamentDetailV1 = TournamentV1 & { startDate: string };

export type TournamentsV1 = {
    activeTournaments: TournamentV1[];
    availableTournaments: TournamentV1[];
};

export type TournamentParticipantV1 = {
    id: string;
    userId: string;
    correctWinners: number | null;
    correctScores: number | null;
    totalPredictions: number | null;
    points: number | null;
    userName: string;
    rank: number;
};

export type TournamentFailureV1 = {
    ok: false;
    code:
        | 'INVALID_INPUT'
        | 'UNAUTHENTICATED'
        | 'FORBIDDEN'
        | 'NOT_FOUND'
        | 'PERSISTENCE_ERROR';
    message: string;
    fieldErrors?: Partial<Record<keyof CreateTournamentV1Input, string>>;
};

export type TournamentResultV1<T> = { ok: true; data: T } | TournamentFailureV1;

export type TournamentInitialDataV1 = {
    viewerId: string | null;
    data: TournamentsV1;
};
