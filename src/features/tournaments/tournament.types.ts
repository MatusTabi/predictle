import type { tournament } from './tournament.schema';
import type { tournamentParticipant } from './participant.schema';
import type { createTournamentRepository } from './repository';

export type Tournament = typeof tournament.$inferSelect;

export type TournamentParticipant = typeof tournamentParticipant.$inferSelect;

export type TournamentInput = {
    name: string;
    category: string;
    startDate: string;
    joiningMode: JoiningMode;
};

export type JoiningMode = 'open' | 'invite-only';

export type ActiveInvitation = { token: string; expiresAt: number };

export type TournamentSettings = {
    tournamentId: string;
    joiningMode: JoiningMode;
    invitation: ActiveInvitation | null;
};

export type CreateTournamentInput = TournamentInput & { slug: string };

export type TournamentSummary = {
    id: string;
    slug: string;
    title: string;
    category: string;
    isLive: boolean;
    startStatus: 'upcoming' | 'started' | 'invalid';
    players: number;
    joiningMode: JoiningMode;
};

export type TournamentDetail = TournamentSummary & { startDate: string };

export type TournamentDependencies = {
    repository: ReturnType<typeof createTournamentRepository>;
    userId: string | null;
    now: () => Date;
    generateToken?: () => string;
};

export type TournamentErrorCode =
    | 'INVALID_INPUT'
    | 'UNAUTHENTICATED'
    | 'FORBIDDEN'
    | 'NOT_FOUND';

export type TournamentFieldErrors = Partial<
    Record<keyof TournamentInput, string>
>;
