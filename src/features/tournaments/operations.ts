import { z } from 'zod';
import { TournamentError } from './errors';
import { tournamentDetail, tournamentSummary } from './mapper';
import {
    suffixedTournamentSlug,
    tournamentIdentifierSchema,
    tournamentSlug,
} from './tournament.rules';
import {
    createTournamentInputSchema,
    generateInvitationToken,
    invitationJoinSchema,
    invitationLifetimeMs,
    invitationReferenceSchema,
    invitationTokenSchema,
    tournamentReferenceSchema,
    tournamentSettingsSchema,
} from './invitation.rules';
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
    generateToken = generateInvitationToken,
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
            const row = await repository.getVisibleTournamentBySlug(
                identifier(input),
                userId,
            );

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

            if (
                !(await repository.admitParticipant(
                    viewerId,
                    tournamentId,
                    now().getTime(),
                ))
            ) {
                throw new TournamentError('NOT_FOUND', 'Tournament not found.');
            }

            return { success: true };
        },

        createTournament: async (payload: unknown) => {
            const viewerId = requireUser();

            const parsed = createTournamentInputSchema.safeParse(payload);

            if (!parsed.success) {
                const errors = z.flattenError(parsed.error).fieldErrors;

                const fieldErrors: TournamentFieldErrors = {
                    name: errors.name?.[0],
                    category: errors.category?.[0],
                    startDate: errors.startDate?.[0],
                    joiningMode: errors.joiningMode?.[0],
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

            const row = await repository.createTournament(
                {
                    ...parsed.data,
                    slug,
                },
                viewerId,
            );

            return tournamentDetail(row, 1, now());
        },

        getSettings: async (input: unknown) => {
            const viewerId = requireUser();
            const parsed = tournamentReferenceSchema.safeParse(input);

            if (!parsed.success) {
                throw new TournamentError(
                    'INVALID_INPUT',
                    'Invalid tournament identifier.',
                );
            }

            const settings = await repository.getSettings(
                viewerId,
                parsed.data.tournamentId,
                now().getTime(),
            );

            if (!settings) {
                throw new TournamentError(
                    'FORBIDDEN',
                    'Only participants can manage this tournament.',
                );
            }

            return settings;
        },

        updateSettings: async (input: unknown) => {
            const viewerId = requireUser();
            const parsed = tournamentSettingsSchema.safeParse(input);

            if (!parsed.success) {
                throw new TournamentError(
                    'INVALID_INPUT',
                    'Choose a valid joining mode and tournament.',
                );
            }

            if (
                !(await repository.updateSettings(
                    viewerId,
                    parsed.data.tournamentId,
                    parsed.data.joiningMode,
                ))
            ) {
                throw new TournamentError(
                    'FORBIDDEN',
                    'Only participants can manage this tournament.',
                );
            }

            return { success: true };
        },

        createInvitation: async (input: unknown) => {
            const viewerId = requireUser();
            const parsed = tournamentReferenceSchema.safeParse(input);

            if (!parsed.success) {
                throw new TournamentError(
                    'INVALID_INPUT',
                    'Invalid tournament identifier.',
                );
            }

            const token = invitationTokenSchema.parse(generateToken());
            const issuedAt = now().getTime();
            const invitation = await repository.issueInvitation(
                viewerId,
                parsed.data.tournamentId,
                token,
                issuedAt,
                issuedAt + invitationLifetimeMs,
            );

            if (!invitation) {
                throw new TournamentError(
                    'FORBIDDEN',
                    'Only participants of an invite-only tournament can create invitations.',
                );
            }

            return invitation;
        },

        revokeInvitation: async (input: unknown) => {
            const viewerId = requireUser();
            const parsed = tournamentReferenceSchema.safeParse(input);

            if (!parsed.success) {
                throw new TournamentError(
                    'INVALID_INPUT',
                    'Invalid tournament identifier.',
                );
            }

            if (
                !(await repository.revokeInvitation(
                    viewerId,
                    parsed.data.tournamentId,
                ))
            ) {
                throw new TournamentError(
                    'FORBIDDEN',
                    'Only participants can manage this tournament.',
                );
            }

            return { success: true };
        },

        previewInvitation: async (input: unknown) => {
            const parsed = invitationReferenceSchema.safeParse(input);

            if (!parsed.success) {
                return null;
            }

            const row = await repository.getInvitationTournament(
                parsed.data.token,
                now().getTime(),
            );

            if (!row) {
                return null;
            }

            const counts = await repository.getTournamentParticipantCounts([
                row.id,
            ]);

            return tournamentDetail(row, counts[row.id] ?? 0, now());
        },

        joinInvitation: async (input: unknown) => {
            const viewerId = requireUser();
            const parsed = invitationJoinSchema.safeParse(input);

            if (
                !parsed.success ||
                !(await repository.admitParticipant(
                    viewerId,
                    parsed.data.tournamentId,
                    now().getTime(),
                    parsed.data.token,
                ))
            ) {
                throw new TournamentError(
                    'NOT_FOUND',
                    'Invitation unavailable. Ask a participant for a new link.',
                );
            }

            return { success: true };
        },
    };
};
