import { z } from 'zod';
import { createMatchV2Schema, endMatchV2Schema } from './contracts/v2';
import type { MatchMutationV2 } from './contracts/v2';
import type { MatchBoundaryDependencies } from './boundary.types';

export const createMatchBoundaryV2 = ({
    operations,
    revalidate,
}: MatchBoundaryDependencies) => {
    const mutate = async (
        slug: string,
        operation: () => Promise<unknown>,
    ): Promise<MatchMutationV2> => {
        try {
            await operation();
        } catch {
            return {
                ok: false,
                message:
                    'Unable to confirm the save. Check participation and match eligibility, then refresh before retrying.',
            };
        }

        try {
            revalidate(slug);

            return { ok: true, data: { slug } };
        } catch {
            return { ok: true, data: { slug }, refreshWarning: true };
        }
    };

    return {
        create: async (input: unknown): Promise<MatchMutationV2> => {
            const parsed = createMatchV2Schema.safeParse(input);

            if (!parsed.success) {
                const fields = z.flattenError(parsed.error).fieldErrors;

                return {
                    ok: false,
                    message: 'Check the match fields.',
                    fieldErrors: {
                        slug: fields.slug?.[0],
                        homeTeam: fields.homeTeam?.[0],
                        awayTeam: fields.awayTeam?.[0],
                        startsAtLocal: fields.startsAtLocal?.[0],
                    },
                };
            }

            const { slug, homeTeam, awayTeam, startsAtLocal } = parsed.data;

            const form = new FormData();

            form.set('homeTeam', homeTeam);
            form.set('awayTeam', awayTeam);
            form.set('startsAt', startsAtLocal);

            return mutate(slug, () =>
                operations.addTournamentMatch(slug, form),
            );
        },

        end: async (input: unknown): Promise<MatchMutationV2> => {
            const parsed = endMatchV2Schema.safeParse(input);

            if (!parsed.success) {
                const fields = z.flattenError(parsed.error).fieldErrors;

                return {
                    ok: false,
                    message: 'Enter valid whole-number final scores.',
                    fieldErrors: {
                        slug: fields.slug?.[0],
                        matchId: fields.matchId?.[0],
                        homeScore: fields.homeScore?.[0],
                        awayScore: fields.awayScore?.[0],
                    },
                };
            }

            const { slug, matchId, homeScore, awayScore } = parsed.data;

            const form = new FormData();

            form.set('matchId', matchId);
            form.set('homeScore', String(homeScore));
            form.set('awayScore', String(awayScore));

            return mutate(slug, () =>
                operations.endTournamentMatch(slug, form),
            );
        },
    };
};
