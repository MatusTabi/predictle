'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { joinTournamentV2 } from '../actions/v2';
import { unwrapTournamentResultV2 } from './action-result';
import { tournamentsQueryKey } from './query-identity';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export const useJoinTournamentMutation = () => {
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const router = useRouter();

    return useMutation({
        mutationFn: async (tournamentId: string) =>
            unwrapTournamentResultV2(await joinTournamentV2({ tournamentId })),
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: tournamentsQueryKey(session?.user?.id ?? null),
            });

            router.refresh();
        },
    });
};
