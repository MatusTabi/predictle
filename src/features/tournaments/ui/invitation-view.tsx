'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { joinInvitationV2, signInForInvitationV2 } from '../actions/v2';
import { formatTournamentStart } from '../tournament.rules';
import { tournamentsQueryKey } from './query-identity';
import type { InvitationViewProps } from './tournament-ui.types';

export const InvitationView = ({
    token,
    tournament,
    signedIn,
    isParticipant,
}: InvitationViewProps) => {
    const [error, setError] = useState('');

    const [pending, startTransition] = useTransition();

    const router = useRouter();

    const queryClient = useQueryClient();

    const { data: session } = useSession();

    if (!tournament) {
        return (
            <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
                <h1 className="text-3xl font-bold">Invitation unavailable</h1>
                <p>
                    This link may have expired or been revoked. Ask a
                    participant for a new invitation.
                </p>
                <Link href="/tournament" className="underline">
                    Browse open tournaments
                </Link>
            </main>
        );
    }

    const confirm = () =>
        startTransition(async () => {
            setError('');

            try {
                const result = signedIn
                    ? await joinInvitationV2({
                          tournamentId: tournament.id,
                          token,
                      })
                    : await signInForInvitationV2({ token });

                if (!result.ok) {
                    setError(result.message);

                    return;
                }

                if (!signedIn) {
                    return;
                }

                try {
                    await queryClient.invalidateQueries({
                        queryKey: tournamentsQueryKey(
                            session?.user?.id ?? null,
                        ),
                    });
                } catch {
                    // Admission succeeded; navigate rather than encourage a duplicate retry.
                }

                router.push(`/tournament/${tournament.slug}`);
                router.refresh();
            } catch {
                setError(
                    'Unable to continue. Try again or request a new invitation.',
                );
            }
        });

    return (
        <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4 sm:p-8">
            <h1 className="break-words text-3xl font-bold">
                Invitation to {tournament.title}
            </h1>
            <p>
                {tournament.category} ·{' '}
                {formatTournamentStart(tournament.startDate)}
            </p>
            <p>{tournament.players} participants</p>
            <p>
                Joining requires your confirmation. Matches, predictions, and
                the leaderboard are available only after joining.
            </p>
            {isParticipant ? (
                <Link
                    href={`/tournament/${tournament.slug}`}
                    className="rounded-lg border border-inverse-on-surface px-5 py-3 underline"
                >
                    You already participate. Open tournament
                </Link>
            ) : (
                <Button
                    onClick={confirm}
                    disabled={pending}
                    className="min-h-12"
                >
                    {pending
                        ? 'Continuing…'
                        : signedIn
                          ? 'Join tournament'
                          : 'Sign in with Google'}
                </Button>
            )}
            {!signedIn && (
                <p>
                    After sign-in you will return here to confirm joining. The
                    invitation must still be valid.
                </p>
            )}
            {error && <p role="alert">{error}</p>}
        </main>
    );
};
