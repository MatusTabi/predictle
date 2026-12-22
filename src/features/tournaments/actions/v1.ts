'use server';

import { revalidatePath } from 'next/cache';
import { getTournamentFeature } from '../runtime';
import { safeTournamentResultV1 } from '../boundary';
import type {
    TournamentDetailV1,
    TournamentResultV1,
    TournamentsV1,
} from '../contracts/v1.types';

export const getTournamentsV1 = async (): Promise<
    TournamentResultV1<TournamentsV1>
> => {
    const resolved = await safeTournamentResultV1(getTournamentFeature);

    return resolved.ok ? resolved.data.v1.getTournamentsV1() : resolved;
};

export const createTournamentV1 = async (
    input: unknown,
): Promise<TournamentResultV1<TournamentDetailV1>> => {
    const resolved = await safeTournamentResultV1(getTournamentFeature);

    if (!resolved.ok) {
        return resolved;
    }

    const result = await resolved.data.v1.createTournamentV1(input);

    if (result.ok) {
        revalidatePath('/tournament');
    }

    return result;
};

export const joinTournamentV1 = async (
    input: unknown,
): Promise<TournamentResultV1<{ success: boolean }>> => {
    const resolved = await safeTournamentResultV1(getTournamentFeature);

    if (!resolved.ok) {
        return resolved;
    }

    const result = await resolved.data.v1.joinTournamentV1(input);

    if (result.ok) {
        revalidatePath('/tournament', 'layout');
    }

    return result;
};
