import 'server-only';

import { getTournamentFeature } from './runtime';
import type { TournamentParticipantV1 } from './contracts/v1.types';

export const getTournamentListV1 = async () => {
    const feature = await getTournamentFeature();

    return {
        viewerId: feature.userId,
        data: await feature.v1.getPublicTournamentsV1(),
    };
};

export const getTournamentBySlugV1 = async (slug: string) =>
    (await getTournamentFeature()).v1.getTournamentBySlugV1(slug);

export const getTournamentParticipantsV1 = async (
    tournamentId: string,
): Promise<TournamentParticipantV1[]> =>
    (await getTournamentFeature()).operations.getTournamentParticipants(
        tournamentId,
    );

// Small server-to-server compatibility API; identity is resolved here, not by callers.
export const requireParticipant = async (tournamentId: string) =>
    (await getTournamentFeature()).operations.requireParticipant(tournamentId);

export const canAccessTournament = async (tournamentId: string) =>
    (await getTournamentFeature()).operations.canAccessTournament(tournamentId);

export const getTournamentBySlug = getTournamentBySlugV1;
