'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { addTournamentMatch, endTournamentMatch } from '../service';
import {
    addTournamentMatchV1Schema,
    endTournamentMatchV1Schema,
} from '../contracts/v1';
import type { MatchResultV1 } from '../contracts/v1';

const refreshAfterCommit = (slug: string): MatchResultV1 => {
    try {
        revalidatePath(`/tournament/${slug}`, 'layout');

        return { ok: true, data: { slug } };
    } catch {
        return { ok: true, data: { slug }, refreshWarning: true };
    }
};

export const addTournamentMatchV1 = async (
    input: unknown,
): Promise<MatchResultV1> => {
    const parsed = addTournamentMatchV1Schema.safeParse(input);

    if (!parsed.success) {
        const fields = z.flattenError(parsed.error).fieldErrors;

        return {
            ok: false,
            message: 'Check the match fields.',
            fieldErrors: {
                slug: fields.slug?.[0],
                homeTeam: fields.homeTeam?.[0],
                awayTeam: fields.awayTeam?.[0],
                startsAt: fields.startsAt?.[0],
            },
        };
    }

    const form = new FormData();

    form.set('homeTeam', parsed.data.homeTeam);
    form.set('awayTeam', parsed.data.awayTeam);
    form.set('startsAt', parsed.data.startsAt);

    let tournament: Awaited<ReturnType<typeof addTournamentMatch>>;

    try {
        tournament = await addTournamentMatch(parsed.data.slug, form);
    } catch {
        return {
            ok: false,
            message:
                'Unable to confirm the new match. Refresh before retrying.',
        };
    }

    return refreshAfterCommit(tournament.slug);
};

export const endTournamentMatchV1 = async (
    input: unknown,
): Promise<MatchResultV1> => {
    const parsed = endTournamentMatchV1Schema.safeParse(input);

    if (!parsed.success) {
        const fields = z.flattenError(parsed.error).fieldErrors;

        return {
            ok: false,
            message: 'Enter valid whole-number scores.',
            fieldErrors: {
                slug: fields.slug?.[0],
                matchId: fields.matchId?.[0],
                homeScore: fields.homeScore?.[0],
                awayScore: fields.awayScore?.[0],
            },
        };
    }

    const form = new FormData();

    form.set('matchId', parsed.data.matchId);
    form.set('homeScore', String(parsed.data.homeScore));
    form.set('awayScore', String(parsed.data.awayScore));

    let tournament: Awaited<ReturnType<typeof endTournamentMatch>>;

    try {
        tournament = await endTournamentMatch(parsed.data.slug, form);
    } catch {
        return {
            ok: false,
            message: 'Unable to confirm the result. Refresh before retrying.',
        };
    }

    return refreshAfterCommit(tournament.slug);
};
