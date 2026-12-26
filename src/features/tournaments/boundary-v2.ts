import type { createTournamentOperations } from './operations';
import type { TournamentDetail, TournamentSummary } from './tournament.types';
import type {
    TournamentDetailV2,
    TournamentResultV2,
    TournamentV2,
} from './contracts/v2.types';
import { safeTournamentResultV1 } from './boundary';
import { TournamentError } from './errors';
import { tournamentReferenceSchema } from './invitation.rules';

const summaryV2 = (value: TournamentSummary): TournamentV2 => ({
    id: value.id,
    slug: value.slug,
    title: value.title,
    category: value.category,
    isLive: value.isLive,
    startStatus: value.startStatus,
    players: value.players,
    joiningMode: value.joiningMode,
});

const detailV2 = (value: TournamentDetail): TournamentDetailV2 => ({
    ...summaryV2(value),
    startDate: value.startDate,
});

// Failure shapes are compatible; the reusable safe exception translation stays internal.
export const safeTournamentResultV2 = <T>(
    operation: () => Promise<T>,
): Promise<TournamentResultV2<T>> => safeTournamentResultV1(operation);

export const retiredInvitationRevocation = async (): Promise<
    TournamentResultV2<{ success: boolean }>
> => ({
    ok: false,
    code: 'FORBIDDEN',
    message:
        'Standalone revocation is no longer available. Refresh the page to manage invitations.',
});

export const createTournamentBoundaryV2 = (
    operations: ReturnType<typeof createTournamentOperations>,
    userId: string | null,
) => {
    const getPublicTournamentsV2 = async () => ({
        activeTournaments: (await operations.getActiveTournaments()).map(
            summaryV2,
        ),
        availableTournaments: (await operations.getAvailableTournaments()).map(
            summaryV2,
        ),
    });

    return {
        getPublicTournamentsV2,

        getTournamentsV2: () =>
            safeTournamentResultV2(async () => {
                if (!userId) {
                    throw new TournamentError(
                        'UNAUTHENTICATED',
                        'Sign in to continue.',
                    );
                }

                return getPublicTournamentsV2();
            }),

        getTournamentBySlugV2: async (slug: string) => {
            const value = await operations.getTournamentBySlug(slug);

            return value ? detailV2(value) : null;
        },

        createTournamentV2: (input: unknown) =>
            safeTournamentResultV2(async () =>
                detailV2(await operations.createTournament(input)),
            ),

        joinTournamentV2: (input: unknown) =>
            safeTournamentResultV2(async () => {
                if (!userId) {
                    throw new TournamentError(
                        'UNAUTHENTICATED',
                        'Sign in to continue.',
                    );
                }

                const parsed = tournamentReferenceSchema.safeParse(input);

                if (!parsed.success) {
                    throw new TournamentError(
                        'INVALID_INPUT',
                        'Invalid tournament identifier.',
                    );
                }

                return operations.joinTournament(parsed.data.tournamentId);
            }),

        getSettingsV2: (input: unknown) =>
            safeTournamentResultV2(() => operations.getSettings(input)),

        updateSettingsV2: (input: unknown) =>
            safeTournamentResultV2(() => operations.updateSettings(input)),

        createInvitationV2: (input: unknown) =>
            safeTournamentResultV2(() => operations.createInvitation(input)),

        revokeInvitationV2: async (input: unknown) => {
            void input;

            return retiredInvitationRevocation();
        },

        previewInvitationV2: async (input: unknown) => {
            const value = await operations.previewInvitation(input);

            return value ? detailV2(value) : null;
        },

        joinInvitationV2: (input: unknown) =>
            safeTournamentResultV2(() => operations.joinInvitation(input)),
    };
};
