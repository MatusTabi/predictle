'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { joinTournamentV1 } from '../actions/v1';
import { unwrapTournamentResultV1 } from './action-result';
import { tournamentsQueryKey } from './query-identity';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export const useJoinTournamentMutation = () => {
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const router = useRouter();

    return useMutation({
        mutationFn: async (tournamentId: string) =>
            unwrapTournamentResultV1(await joinTournamentV1({ tournamentId })),
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: tournamentsQueryKey(session?.user?.id ?? null),
            });

            router.refresh();
        },
    });
};
