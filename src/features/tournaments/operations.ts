import { z } from 'zod';
import { TournamentError } from './errors';
import { tournamentDetail, tournamentSummary } from './mapper';
import {
    suffixedTournamentSlug,
    tournamentIdentifierSchema,
    tournamentInputSchema,
    tournamentSlug,
} from './tournament.rules';
import type {
    TournamentDependencies,
    TournamentFieldErrors,
} from './tournament.types';

const identifier = (input: unknown) => {
    const parsed = tournamentIdentifierSchema.safeParse(input);

    if (!parsed.success) {
        throw new TournamentError(
            'INVALID_INPUT',
            'Invalid input. Check the tournament identifier.',
        );
    }

    return parsed.data;
};

export const createTournamentOperations = ({
    repository,
    userId,
    now,
}: TournamentDependencies) => {
    const requireUser = () => {
        if (!userId) {
            throw new TournamentError(
                'UNAUTHENTICATED',
                'Sign in to continue.',
            );
        }

        return userId;
    };

    const requireParticipant = async (input: unknown) => {
        const tournamentId = identifier(input);

        const viewerId = requireUser();

        if (!(await repository.isParticipant(viewerId, tournamentId))) {
            throw new TournamentError(
                'FORBIDDEN',
                'Join this tournament to access its content.',
            );
        }

        return viewerId;
    };

    return {
        requireParticipant,

        getActiveTournaments: async () => {
            if (!userId) {
                return [];
            }

            const rows = await repository.getActiveTournaments(userId);

            const counts = await repository.getTournamentParticipantCounts(
                rows.map((row) => row.tournament.id),
            );

            const current = now();

            return rows.map(({ tournament }) =>
                tournamentSummary(
                    tournament,
                    counts[tournament.id] ?? 0,
                    current,
                ),
            );
        },

        getAvailableTournaments: async () => {
            const rows = await repository.getAvailableTournaments(userId);

            const counts = await repository.getTournamentParticipantCounts(
                rows.map((row) => row.id),
            );

            const current = now();

            return rows.map((row) =>
                tournamentSummary(row, counts[row.id] ?? 0, current),
            );
        },

        canAccessTournament: async (input: unknown) => {
            const tournamentId = identifier(input);

            return (
                userId !== null &&
                repository.isParticipant(userId, tournamentId)
            );
        },

        getTournamentBySlug: async (input: unknown) => {
            const row = await repository.getTournamentBySlug(identifier(input));

            if (!row) {
                return null;
            }

            const counts = await repository.getTournamentParticipantCounts([
                row.id,
            ]);

            return tournamentDetail(row, counts[row.id] ?? 0, now());
        },

        getTournamentParticipants: async (input: unknown) => {
            const tournamentId = identifier(input);

            await requireParticipant(tournamentId);

            return repository.getTournamentParticipants(tournamentId);
        },

        joinTournament: async (input: unknown) => {
            const viewerId = requireUser();

            const tournamentId = identifier(input);

            if (!(await repository.getTournamentById(tournamentId))) {
                throw new TournamentError('NOT_FOUND', 'Tournament not found.');
            }

            await repository.ensureTournamentParticipation(
                viewerId,
                tournamentId,
            );

            return { success: true };
        },

        createTournament: async (payload: unknown) => {
            requireUser();

            const parsed = tournamentInputSchema.safeParse(payload);

            if (!parsed.success) {
                const errors = z.flattenError(parsed.error).fieldErrors;

                const fieldErrors: TournamentFieldErrors = {
                    name: errors.name?.[0],
                    category: errors.category?.[0],
                    startDate: errors.startDate?.[0],
                };

                throw new TournamentError(
                    'INVALID_INPUT',
                    'Invalid input. Check the required fields and values.',
                    fieldErrors,
                );
            }

            const base = tournamentSlug(parsed.data.name);

            let slug = base;

            let suffix = 2;

            while (await repository.getTournamentBySlug(slug)) {
                slug = suffixedTournamentSlug(base, suffix);
                suffix += 1;
            }

            const row = await repository.createTournament({
                ...parsed.data,
                slug,
            });

            return tournamentDetail(row, 0, now());
        },
    };
};
