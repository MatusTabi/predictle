'use client';

import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { getTournamentsV2 } from '../actions/v2';
import { getOwnedInitialData, tournamentsQueryKey } from './query-identity';
import type { TournamentInitialDataV2 } from '../contracts/v2.types';
import { unwrapTournamentResultV2 } from './action-result';

export const useTournamentsQuery = (initial: TournamentInitialDataV2) => {
    const { data: session, status } = useSession();
    const viewerId = session?.user?.id ?? null;

    return useQuery({
        queryKey: tournamentsQueryKey(viewerId),
        queryFn: async () => unwrapTournamentResultV2(await getTournamentsV2()),
        enabled: status === 'authenticated',
        initialData: getOwnedInitialData(
            initial,
            viewerId,
            status !== 'loading',
        ),
    });
};
