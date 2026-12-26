'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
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
    const notify = useToast();

    const [pending, startTransition] = useTransition();

    const router = useRouter();

    const queryClient = useQueryClient();

    const { data: session } = useSession();

    if (!tournament) {
        return (
            <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
                <h1 className="text-3xl font-bold">Invitation unavailable</h1>
                <p>
                    This link may have expired or been replaced. Ask a
                    participant for a new invitation.
                </p>
                <Link href="/tournament" className="underline">
                    Browse open tournaments
                </Link>
            </main>
        );
    }

    const confirm = () => {
        if (pending) {
            return;
        }

        startTransition(async () => {
            let result: Awaited<ReturnType<typeof joinInvitationV2>>;

            try {
                result = signedIn
                    ? await joinInvitationV2({
                          tournamentId: tournament.id,
                          token,
                      })
                    : await signInForInvitationV2({ token });
            } catch {
                notify({
                    title: 'Unable to confirm the action.',
                    description: 'Refresh the page before retrying.',
                    variant: 'error',
                });

                return;
            }

            if (!result.ok) {
                notify({
                    title:
                        result.code === 'PERSISTENCE_ERROR'
                            ? 'Unable to confirm the action. Refresh before retrying.'
                            : result.message,
                    variant: 'error',
                });

                return;
            }

            if (!signedIn) {
                return;
            }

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
                    ? 'Some data could not refresh. Opening your tournament.'
                    : undefined,
                variant: refreshWarning ? 'warning' : 'success',
            });
            router.push(`/tournament/${tournament.slug}`);
            router.refresh();
        });
    };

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
        </main>
    );
};
