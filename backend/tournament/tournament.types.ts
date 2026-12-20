import type { createTournamentRepository } from './repository.factory';
import type { ServerContext } from '../access/access.types';

export type CreateTournamentInput = {
    name: string;
    slug: string;
    category: string;
    startDate: string;
};

export type TournamentDependencies = ServerContext & {
    repository: ReturnType<typeof createTournamentRepository>;
};

export type TournamentInitialData = {
    viewerId: string | null;
    data: import('./types').TournamentsResponse;
};
