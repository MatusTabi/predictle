'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
import { createInvitationV3, updateTournamentSettingsV3 } from '../actions/v3';
import { tournamentSettingsV3Schema } from '../contracts/v3';
import type {
    TournamentSettingsV3Input,
    TournamentResultV3,
} from '../contracts/v3';
import type { TournamentSettingsProps } from './tournament-ui.types';
import { tournamentsQueryKey } from './query-identity';
import { InvitationControls } from './invitation-controls';

export const TournamentSettingsForm = ({
    tournament,
    settings,
}: TournamentSettingsProps) => {
    const form = useForm<TournamentSettingsV3Input>({
        resolver: zodResolver(tournamentSettingsV3Schema),
        defaultValues: {
            tournamentId: tournament.id,
            joiningMode: settings.joiningMode,
        },
    });

    const [invitation, setInvitation] = useState(settings.invitation);

    const [busy, setBusy] = useState(false);

    const [joiningMode, setJoiningMode] = useState(settings.joiningMode);

    const notify = useToast();

    const router = useRouter();

    const { data: session } = useSession();

    const queryClient = useQueryClient();

    const run = async <T,>(
        action: () => Promise<TournamentResultV3<T>>,
        success: (value: T) => void,
        successMessage: string,
    ) => {
        if (busy) {
            return;
        }

        setBusy(true);

        try {
            let result: TournamentResultV3<T>;

            try {
                result = await action();
            } catch {
                notify({
                    title: 'Unable to confirm the change.',
                    description: 'Refresh the page before retrying.',
                    variant: 'error',
                });

                return;
            }

            if (!result.ok) {
                notify({
                    title:
                        result.code === 'PERSISTENCE_ERROR'
                            ? 'Unable to confirm the change. Refresh before retrying.'
                            : result.message,
                    variant: 'error',
                });

                return;
            }

            success(result.data);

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
                title: successMessage,
                description: refreshWarning
                    ? 'Saved, but some data could not refresh. Refresh the page before making further changes.'
                    : undefined,
                variant: refreshWarning ? 'warning' : 'success',
            });
            router.refresh();
        } finally {
            setBusy(false);
        }
    };

    const resetInvitation = () => {
        void run(
            () => createInvitationV3({ tournamentId: tournament.id }),
            setInvitation,
            invitation ? 'Invitation link reset.' : 'Invitation created.',
        );
    };

    return (
        <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-8">
            <Link href={`/tournament/${tournament.slug}`} className="underline">
                Back to tournament
            </Link>
            <h1 className="break-words text-3xl font-bold">
                Joining settings: {tournament.title}
            </h1>
            <p>
                Every participant can manage joining and invitations. Existing
                participants keep their access.
            </p>
            <form
                noValidate
                aria-busy={busy}
                onSubmit={form.handleSubmit((values) =>
                    run(
                        () => updateTournamentSettingsV3(values),
                        () => {
                            if (values.joiningMode !== joiningMode) {
                                setInvitation(null);
                            }

                            setJoiningMode(values.joiningMode);
                        },
                        'Joining settings saved.',
                    ),
                )}
                className="flex flex-col gap-3 rounded-lg border border-inverse-on-surface p-5"
            >
                <label htmlFor="joining-mode" className="font-medium">
                    Who can join?
                </label>
                <select
                    id="joining-mode"
                    {...form.register('joiningMode')}
                    disabled={busy}
                    aria-describedby="joining-mode-help joining-mode-error"
                    aria-invalid={Boolean(form.formState.errors.joiningMode)}
                    className="min-h-12 rounded-lg border border-inverse-on-surface bg-surface px-4 text-on-surface"
                >
                    <option value="invite-only">By invitation only</option>
                    <option value="open">Anyone signed in</option>
                </select>
                <p id="joining-mode-help">
                    Changing this setting invalidates the current invitation.
                </p>
                <p id="joining-mode-error" role="alert">
                    {form.formState.errors.joiningMode?.message}
                </p>
                <Button
                    type="submit"
                    disabled={busy}
                    className="min-h-12 text-on-primary"
                >
                    Save joining mode
                </Button>
            </form>
            {joiningMode === 'invite-only' ? (
                <section
                    aria-label="Invitations"
                    className="flex flex-col gap-4 rounded-lg border border-inverse-on-surface p-5"
                >
                    <h2 className="text-xl font-semibold">Invitation</h2>
                    <p>
                        Reusable for one hour. Creating a new invitation
                        immediately invalidates the previous link.
                    </p>
                    {invitation ? (
                        <>
                            <InvitationControls
                                invitation={invitation}
                                busy={busy}
                                onReset={resetInvitation}
                            />
                        </>
                    ) : (
                        <>
                            <p>No active invitation at the last refresh.</p>
                            <Button
                                type="button"
                                disabled={busy}
                                onClick={resetInvitation}
                                className="min-h-12 text-on-primary"
                            >
                                Create invitation
                            </Button>
                        </>
                    )}
                </section>
            ) : (
                <p>
                    This tournament is open. Share its ordinary tournament URL
                    to invite people.
                </p>
            )}
            <p role="status" aria-live="polite">
                {busy ? 'Saving…' : ''}
            </p>
        </main>
    );
};
