'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth/auth';
import {
    createTournament,
    getActiveTournaments,
    getAvailableTournaments,
    joinTournament,
} from './service';
import type { TournamentsResponse } from './types';

export const getTournamentsAction = async (): Promise<TournamentsResponse> => {
    if (!(await auth())?.user?.id) {
        throw new Error('Sign in to continue.');
    }

    const [activeTournaments, availableTournaments] = await Promise.all([
        getActiveTournaments(),
        getAvailableTournaments(),
    ]);

    return { activeTournaments, availableTournaments };
};

export const joinTournamentAction = async (tournamentId: string) => {
    const result = await joinTournament(tournamentId);

    revalidatePath('/tournament', 'layout');

    return result;
};

export const createTournamentAction = async (formData: FormData) => {
    const tournament = await createTournament(formData);

    revalidatePath('/tournament');
    redirect(`/tournament/${tournament.slug}`);
};
