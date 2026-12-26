'use client';

import { signIn, useSession } from 'next-auth/react';
import { useJoinTournamentMutation } from './mutation';
import type { TournamentAccessNoticeProps } from './tournament-ui.types';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';

const TournamentAccessNotice = ({
    tournament,
}: TournamentAccessNoticeProps) => {
    const { status } = useSession();

    const mutation = useJoinTournamentMutation();

    const notify = useToast();

    return (
        <section className="rounded-lg border border-inverse-on-surface p-8">
            <p className="mb-4">
                Join this tournament to view matches, predictions, and the
                leaderboard.
            </p>
            <Button
                disabled={status === 'loading' || mutation.isPending}
                onClick={() => {
                    if (status !== 'authenticated') {
                        void signIn('google', {
                            callbackUrl: `/tournament/${tournament.slug}`,
                        }).catch(() =>
                            notify({
                                title: 'Unable to start sign-in. Please try again.',
                                variant: 'error',
                            }),
                        );

                        return;
                    }

                    mutation.mutate(tournament.id);
                }}
            >
                {mutation.isPending
                    ? 'Joining…'
                    : status === 'authenticated'
                      ? 'Join tournament'
                      : 'Sign in to join'}
            </Button>
        </section>
    );
};

export default TournamentAccessNotice;
