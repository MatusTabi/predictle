'use client';

import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { getTournamentsAction } from './action';
import { getOwnedInitialData, tournamentsQueryKey } from './query-identity';
import type { TournamentInitialData } from './tournament.types';

export const useTournamentsQuery = (initial: TournamentInitialData) => {
    const { data: session, status } = useSession();
    const viewerId = session?.user?.id ?? null;

    return useQuery({
        queryKey: tournamentsQueryKey(viewerId),
        queryFn: getTournamentsAction,
        enabled: status === 'authenticated',
        initialData: getOwnedInitialData(
            initial,
            viewerId,
            status !== 'loading',
        ),
    });
};
