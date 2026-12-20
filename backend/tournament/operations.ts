import { z } from 'zod';
import {
    formDataSchema,
    identifierSchema,
    identifierMaxLength,
    localDateTimeSchema,
    parseInput,
    requireUser,
    withSafePersistenceErrors,
} from '../access/validation';
import {
    dbTournamentToActiveTournamentDtoList,
    dbTournamentToDetailDto,
    dbTournamentToDtoList,
} from './mapper';
import type { TournamentDependencies } from './tournament.types';

const createSchema = z.object({
    name: z.string().trim().min(1).max(identifierMaxLength),
    category: z.string().trim().min(1).max(100),
    startDate: localDateTimeSchema,
});

export const createTournamentOperations = ({
    repository,
    getUserId,
}: TournamentDependencies) => {
    const requireParticipant = async (input: string) => {
        const tournamentId = parseInput(identifierSchema, input);
        const userId = await requireUser(getUserId);

        if (!(await repository.isParticipant(userId, tournamentId))) {
            throw new Error('Join this tournament to access its content.');
        }

        return userId;
    };

    const getActiveTournaments = async () => {
        const userId = await getUserId();

        if (!userId) {
            return [];
        }

        const rows = await repository.getActiveTournaments(userId);
        const counts = await repository.getTournamentParticipantCounts(
            rows.map((row) => row.tournament.id),
        );

        return dbTournamentToActiveTournamentDtoList(rows, counts);
    };

    const getAvailableTournaments = async () => {
        const rows = await repository.getAvailableTournaments(
            await getUserId(),
        );
        const counts = await repository.getTournamentParticipantCounts(
            rows.map((row) => row.id),
        );

        return dbTournamentToDtoList(rows, counts);
    };

    return {
        requireParticipant,
        getActiveTournaments,
        getAvailableTournaments,

        canAccessTournament: async (input: string) => {
            const tournamentId = parseInput(identifierSchema, input);
            const userId = await getUserId();

            return (
                userId !== null &&
                repository.isParticipant(userId, tournamentId)
            );
        },

        getTournamentBySlug: async (input: string) => {
            const slug = parseInput(identifierSchema, input);
            const row = await repository.getTournamentBySlug(slug);

            if (!row) {
                return null;
            }

            const counts = await repository.getTournamentParticipantCounts([
                row.id,
            ]);

            return dbTournamentToDetailDto(row, counts[row.id] ?? 0);
        },

        getTournamentParticipants: async (tournamentId: string) => {
            await requireParticipant(tournamentId);

            return repository.getTournamentParticipants(tournamentId);
        },

        joinTournament: async (input: unknown) => {
            const tournamentId = parseInput(identifierSchema, input);
            const userId = await requireUser(getUserId);

            if (!(await repository.getTournamentById(tournamentId))) {
                throw new Error('Tournament not found.');
            }

            await withSafePersistenceErrors(() =>
                repository.ensureTournamentParticipation(userId, tournamentId),
            );

            return { success: true };
        },

        createTournament: async (payload: unknown) => {
            await requireUser(getUserId);

            const formData = parseInput(formDataSchema, payload);
            const input = parseInput(createSchema, {
                name: formData.get('name'),
                category: formData.get('category'),
                startDate: formData.get('startDate'),
            });
            const base =
                input.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '')
                    .slice(0, identifierMaxLength)
                    .replace(/-+$/g, '') || 'tournament';
            let slug = base;
            let suffix = 2;

            while (await repository.getTournamentBySlug(slug)) {
                const ending = `-${suffix}`;

                slug = `${base.slice(0, identifierMaxLength - ending.length).replace(/-+$/g, '')}${ending}`;
                suffix += 1;
            }

            const row = await withSafePersistenceErrors(() =>
                repository.createTournament({ ...input, slug }),
            );

            return dbTournamentToDetailDto(row, 0);
        },
    };
};
