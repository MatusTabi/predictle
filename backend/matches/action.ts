'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { addTournamentMatch, endTournamentMatch } from './service';
import { disabledSportsDbSync } from './operations';

export const syncMatches = async () => disabledSportsDbSync();

const refreshTournament = (slug: string) => {
    revalidatePath(`/tournament/${slug}`, 'layout');
    redirect(`/tournament/${slug}/matches/edit`);
};

export const addTournamentMatchAction = async (
    slug: string,
    formData: FormData,
) => {
    const tournament = await addTournamentMatch(slug, formData);

    refreshTournament(tournament.slug);
};

export const endTournamentMatchAction = async (
    slug: string,
    formData: FormData,
) => {
    const tournament = await endTournamentMatch(slug, formData);

    refreshTournament(tournament.slug);
};
