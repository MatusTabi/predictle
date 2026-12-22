import type { tournament } from './tournament.schema';
import type { tournamentParticipant } from './participant.schema';
import type { createTournamentRepository } from './repository';

export type Tournament = typeof tournament.$inferSelect;

export type TournamentParticipant = typeof tournamentParticipant.$inferSelect;

export type TournamentInput = {
    name: string;
    category: string;
    startDate: string;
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
};

export type TournamentDetail = TournamentSummary & { startDate: string };

export type TournamentDependencies = {
    repository: ReturnType<typeof createTournamentRepository>;
    userId: string | null;
    now: () => Date;
};

export type TournamentErrorCode =
    | 'INVALID_INPUT'
    | 'UNAUTHENTICATED'
    | 'FORBIDDEN'
    | 'NOT_FOUND';

export type TournamentFieldErrors = Partial<
    Record<keyof TournamentInput, string>
>;
