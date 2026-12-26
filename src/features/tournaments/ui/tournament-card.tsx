'use client';

import { Users } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { useJoinTournamentMutation } from './mutation';
import { signIn, useSession } from 'next-auth/react';
import { useToast } from '@/shared/ui/toast';

import type { TournamentCardProps } from './tournament-ui.types';

const TournamentCard = ({ tournament }: TournamentCardProps) => {
    const joinTournamentMutation = useJoinTournamentMutation();

    const { status } = useSession();

    const notify = useToast();

    return (
        <div className="flex min-h-64 w-full flex-col justify-center gap-2 rounded-lg border border-inverse-on-surface p-5 sm:p-8 md:h-64 md:w-80 md:shrink-0">
            <div className="flex gap-2">
                <span className="self-start bg-primary-container text-on-primary-container px-4 py-2 rounded-full border border-inverse-on-surface text-sm font-medium">
                    {tournament.category}
                </span>
                {tournament.isLive ? (
                    <span className="self-start bg-primary-container text-on-primary-container px-4 py-2 rounded-full border border-inverse-on-surface text-sm font-medium flex gap-2 items-center">
                        <div className="w-2 h-2 rounded-full bg-current" />
                        Started
                    </span>
                ) : (
                    <span className="self-start bg-primary-container text-on-primary-container px-4 py-2 rounded-full border border-inverse-on-surface text-sm font-medium">
                        {tournament.startStatus === 'invalid'
                            ? 'Start unavailable'
                            : 'Upcoming'}
                    </span>
                )}
            </div>
            <h1 className="text-2xl font-semibold">{tournament.title}</h1>
            <div className="flex gap-2 items-center">
                <Users className="w-5 h-5" />
                <span className="text-on-surface/70 text-sm">
                    {tournament.players}{' '}
                    {tournament.players === 1 ? 'player' : 'players'}
                </span>
            </div>
            <Button
                className="mt-2 h-12 w-full p-2 font-semibold text-on-primary sm:w-3/4"
                disabled={
                    joinTournamentMutation.isPending || status === 'loading'
                }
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

                    joinTournamentMutation.mutate(tournament.id);
                }}
            >
                {joinTournamentMutation.isPending
                    ? 'Joining...'
                    : status === 'authenticated'
                      ? 'Join tournament'
                      : 'Sign in to join'}
            </Button>
        </div>
    );
};

export default TournamentCard;
