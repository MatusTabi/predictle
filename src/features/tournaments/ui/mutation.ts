'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { joinTournamentV2 } from '../actions/v2';
import { useToast } from '@/shared/ui/toast';
import { ActionFeedbackError } from '@/shared/ui/action-feedback';
import { tournamentsQueryKey } from './query-identity';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export const useJoinTournamentMutation = () => {
    const queryClient = useQueryClient();

    const { data: session } = useSession();

    const router = useRouter();

    const notify = useToast();

    return useMutation({
        retry: false,
        mutationFn: async (tournamentId: string) => {
            let result: Awaited<ReturnType<typeof joinTournamentV2>>;

            try {
                result = await joinTournamentV2({ tournamentId });
            } catch {
                throw new ActionFeedbackError(
                    'Unable to confirm joining. Refresh before retrying.',
                );
            }

            if (!result.ok) {
                throw new ActionFeedbackError(
                    result.code === 'PERSISTENCE_ERROR'
                        ? 'Unable to confirm joining. Refresh before retrying.'
                        : result.message,
                );
            }

            return result;
        },
        onSuccess: async (result) => {
            let refreshWarning = Boolean(result.refreshWarning);

            try {
                await queryClient.invalidateQueries(
                    {
                        queryKey: tournamentsQueryKey(
                            session?.user?.id ?? null,
                        ),
                    },
                    { throwOnError: true },
                );
            } catch {
                refreshWarning = true;
            }

            notify({
                title: 'Tournament joined.',
                description: refreshWarning
                    ? 'Some data could not refresh. Refresh the page before making further changes.'
                    : undefined,
                variant: refreshWarning ? 'warning' : 'success',
            });
            router.refresh();
        },
        onError: (error) =>
            notify({
                title:
                    error instanceof ActionFeedbackError
                        ? error.message
                        : 'Unable to confirm joining. Refresh before retrying.',
                variant: 'error',
            }),
    });
};
