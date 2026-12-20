export type ServerContext = {
    getUserId: () => Promise<string | null>;
    now: () => Date;
};

export type RequireParticipant = (tournamentId: string) => Promise<string>;
