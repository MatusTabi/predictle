'use client';

import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { getTournamentsV1 } from '../actions/v1';
import { getOwnedInitialData, tournamentsQueryKey } from './query-identity';
import type { TournamentInitialDataV1 } from '../contracts/v1.types';
import { unwrapTournamentResultV1 } from './action-result';

export const useTournamentsQuery = (initial: TournamentInitialDataV1) => {
    const { data: session, status } = useSession();
    const viewerId = session?.user?.id ?? null;

    return useQuery({
        queryKey: tournamentsQueryKey(viewerId),
        queryFn: async () => unwrapTournamentResultV1(await getTournamentsV1()),
        enabled: status === 'authenticated',
        initialData: getOwnedInitialData(
            initial,
            viewerId,
            status !== 'loading',
        ),
    });
};
