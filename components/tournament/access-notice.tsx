'use client';

import { signIn, useSession } from 'next-auth/react';
import { useJoinTournamentMutation } from '@/backend/tournament/mutation';
import type { TournamentDetailDTO } from '@/backend/tournament/types';
import { Button } from '../ui/button';

const TournamentAccessNotice = ({
    tournament,
}: {
    tournament: TournamentDetailDTO;
}) => {
    const { status } = useSession();
    const mutation = useJoinTournamentMutation();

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
                        });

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
            {mutation.isError && (
                <p role="alert" className="mt-4">
                    Unable to join. Please try again.
                </p>
            )}
        </section>
    );
};

export default TournamentAccessNotice;
