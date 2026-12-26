import { joinTournamentV1Schema } from './contracts/v1';
import { TournamentError } from './errors';
import type { TournamentDetail, TournamentSummary } from './tournament.types';
import type { createTournamentOperations } from './operations';
import type {
    TournamentV1,
    TournamentDetailV1,
    TournamentResultV1,
    TournamentsV1,
} from './contracts/v1.types';

const summaryV1 = (value: TournamentSummary): TournamentV1 => ({
    id: value.id,
    slug: value.slug,
    title: value.title,
    category: value.category,
    isLive: value.isLive,
    startStatus: value.startStatus,
    players: value.players,
});

const detailV1 = (value: TournamentDetail): TournamentDetailV1 => ({
    ...summaryV1(value),
    startDate: value.startDate,
});

export const safeTournamentResultV1 = async <T>(
    operation: () => Promise<T>,
): Promise<TournamentResultV1<T>> => {
    try {
        return { ok: true, data: await operation() };
    } catch (error) {
        if (error instanceof TournamentError) {
            return {
                ok: false,
                code: error.code,
                message: error.message,
                ...(error.fieldErrors
                    ? { fieldErrors: error.fieldErrors }
                    : {}),
            };
        }

        return {
            ok: false,
            code: 'PERSISTENCE_ERROR',
            message: 'Unable to load or save tournaments. Please try again.',
        };
    }
};

export const createTournamentBoundaryV1 = (
    operations: ReturnType<typeof createTournamentOperations>,
    userId: string | null,
) => ({
    getTournamentsV1: () =>
        safeTournamentResultV1(async (): Promise<TournamentsV1> => {
            if (!userId) {
                throw new TournamentError(
                    'UNAUTHENTICATED',
                    'Sign in to continue.',
                );
            }

            const [active, available] = await Promise.all([
                operations.getActiveTournaments(),
                operations.getAvailableTournaments(),
            ]);

            return {
                activeTournaments: active.map(summaryV1),
                availableTournaments: available.map(summaryV1),
            };
        }),

    createTournamentV1: (
        input: unknown,
    ): Promise<TournamentResultV1<TournamentDetailV1>> =>
        safeTournamentResultV1(async () => {
            // Deliberately ignore the retired contract's payload, never reinterpret it.
            void input;

            if (!userId) {
                throw new TournamentError(
                    'UNAUTHENTICATED',
                    'Sign in to continue.',
                );
            }

            throw new TournamentError(
                'FORBIDDEN',
                'Refresh the application to create a tournament.',
            );
        }),

    joinTournamentV1: (input: unknown) =>
        safeTournamentResultV1(async () => {
            if (!userId) {
                throw new TournamentError(
                    'UNAUTHENTICATED',
                    'Sign in to continue.',
                );
            }

            const parsed = joinTournamentV1Schema.safeParse(input);

            if (!parsed.success) {
                throw new TournamentError(
                    'INVALID_INPUT',
                    'Invalid input. Check the tournament identifier.',
                );
            }

            return operations.joinTournament(parsed.data.tournamentId);
        }),

    getPublicTournamentsV1: async (): Promise<TournamentsV1> => {
        const [active, available] = await Promise.all([
            operations.getActiveTournaments(),
            operations.getAvailableTournaments(),
        ]);

        return {
            activeTournaments: active.map(summaryV1),
            availableTournaments: available.map(summaryV1),
        };
    },

    getTournamentBySlugV1: async (slug: string) => {
        const tournament = await operations.getTournamentBySlug(slug);

        return tournament ? detailV1(tournament) : null;
    },
});
