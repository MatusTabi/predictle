import 'server-only';

import { getTournamentFeature } from './runtime';
import type { TournamentParticipantV1 } from './contracts/v1.types';
import type { TournamentParticipantV2 } from './contracts/v2.types';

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

export const getTournamentListV2 = async () => {
    const feature = await getTournamentFeature();

    return {
        viewerId: feature.userId,
        data: await feature.v2.getPublicTournamentsV2(),
    };
};

export const getTournamentBySlugV2 = async (slug: string) =>
    (await getTournamentFeature()).v2.getTournamentBySlugV2(slug);

export const getTournamentParticipantsV2 = async (
    tournamentId: string,
): Promise<TournamentParticipantV2[]> =>
    (await getTournamentFeature()).operations.getTournamentParticipants(
        tournamentId,
    );

export const getTournamentSettingsV2 = async (tournamentId: string) =>
    (await getTournamentFeature()).v2.getSettingsV2({ tournamentId });

export const getTournamentSettingsV3 = async (tournamentId: string) =>
    (await getTournamentFeature()).v3.getSettingsV3({ tournamentId });

export const getInvitationPageV2 = async (token: string) => {
    const feature = await getTournamentFeature();
    const tournament = await feature.v2.previewInvitationV2({ token });

    return {
        tournament,
        signedIn: feature.userId !== null,
        isParticipant: tournament
            ? await feature.operations.canAccessTournament(tournament.id)
            : false,
    };
};
