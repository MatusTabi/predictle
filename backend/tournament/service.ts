import 'server-only';

import { auth } from '@/auth/auth';
import { createTournamentOperations } from './operations';
import { tournamentRepository } from './repository';

export const tournamentOperations = createTournamentOperations({
    repository: tournamentRepository,
    getUserId: async () => (await auth())?.user?.id ?? null,
    now: () => new Date(),
});

export const {
    getActiveTournaments,
    getAvailableTournaments,
    getTournamentBySlug,
    getTournamentParticipants,
    canAccessTournament,
    joinTournament,
    createTournament,
} = tournamentOperations;
