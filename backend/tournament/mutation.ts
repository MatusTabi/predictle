'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { joinTournamentAction } from './action';
import { tournamentsQueryKey } from './query-identity';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export const useJoinTournamentMutation = () => {
    const queryClient = useQueryClient();
    const { data: session } = useSession();
    const router = useRouter();

    return useMutation({
        mutationFn: joinTournamentAction,
        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: tournamentsQueryKey(session?.user?.id ?? null),
            });

            router.refresh();
        },
    });
};
