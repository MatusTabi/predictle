'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Button } from '@/shared/ui/button';
import {
    createInvitationV2,
    revokeInvitationV2,
    updateTournamentSettingsV2,
} from '../actions/v2';
import { invitationPath, tournamentSettingsV2Schema } from '../contracts/v2';
import type { JoiningModeV2, TournamentResultV2 } from '../contracts/v2';
import type { TournamentSettingsProps } from './tournament-ui.types';
import { formatTournamentStart } from '../tournament.rules';
import { tournamentsQueryKey } from './query-identity';
import { copyInvitation } from './invitation-sharing';

export const TournamentSettingsForm = ({
    tournament,
    settings,
}: TournamentSettingsProps) => {
    const form = useForm<{ tournamentId: string; joiningMode: JoiningModeV2 }>({
        resolver: zodResolver(tournamentSettingsV2Schema),
        defaultValues: {
            tournamentId: tournament.id,
            joiningMode: settings.joiningMode,
        },
    });

    const [invitation, setInvitation] = useState(settings.invitation);

    const [busy, setBusy] = useState(false);

    const [error, setError] = useState('');

    const [message, setMessage] = useState('');

    const [fallback, setFallback] = useState('');

    const router = useRouter();

    const { data: session } = useSession();

    const queryClient = useQueryClient();

    const run = async <T,>(
        action: () => Promise<TournamentResultV2<T>>,
        success: (value: T) => void,
    ) => {
        setBusy(true);
        setError('');
        setMessage('');
        setFallback('');

        try {
            let result: TournamentResultV2<T>;

            try {
                result = await action();
            } catch {
                setError('Unable to save. Please try again.');

                return;
            }

            if (!result.ok) {
                setError(result.message);

                return;
            }

            success(result.data);
            setMessage('Saved.');

            try {
                await queryClient.invalidateQueries({
                    queryKey: tournamentsQueryKey(session?.user?.id ?? null),
                });
            } catch {
                setMessage(
                    'Saved, but the list could not refresh. Refresh the page before making further changes.',
                );
            }

            router.refresh();
        } finally {
            setBusy(false);
        }
    };

    const copy = async () => {
        if (!invitation) {
            return;
        }

        const result = await copyInvitation(
            invitation.token,
            window.location.origin,
            (url) => navigator.clipboard.writeText(url),
        );

        if (result.copied) {
            setMessage('Invitation copied.');
            setError('');
            setFallback('');
        } else {
            setFallback(result.url);
            setError('Clipboard unavailable. Select and copy the link below.');
        }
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
                        () => updateTournamentSettingsV2(values),
                        () => {
                            if (values.joiningMode !== settings.joiningMode) {
                                setInvitation(null);
                            }
                        },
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
            {settings.joiningMode === 'invite-only' ? (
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
                            <p className="break-all">
                                {invitationPath(invitation.token)}
                            </p>
                            <p>
                                Expires:{' '}
                                {formatTournamentStart(
                                    new Date(
                                        invitation.expiresAt,
                                    ).toISOString(),
                                )}
                                . Status is checked again when joining.
                            </p>
                            <Button
                                disabled={busy}
                                onClick={() => {
                                    void copy();
                                }}
                                className="min-h-12 text-on-primary"
                            >
                                Copy invitation
                            </Button>
                            <Button
                                disabled={busy}
                                onClick={() => {
                                    void run(
                                        () =>
                                            revokeInvitationV2({
                                                tournamentId: tournament.id,
                                            }),
                                        () => setInvitation(null),
                                    );
                                }}
                                className="min-h-12 text-on-primary"
                            >
                                Revoke invitation
                            </Button>
                        </>
                    ) : (
                        <p>No active invitation at the last refresh.</p>
                    )}
                    <Button
                        disabled={busy}
                        onClick={() => {
                            void run(
                                () =>
                                    createInvitationV2({
                                        tournamentId: tournament.id,
                                    }),
                                setInvitation,
                            );
                        }}
                        className="min-h-12 text-on-primary"
                    >
                        {invitation
                            ? 'Replace invitation'
                            : 'Create invitation'}
                    </Button>
                </section>
            ) : (
                <p>
                    This tournament is open. Share its ordinary tournament URL
                    to invite people.
                </p>
            )}
            <p role="status" aria-live="polite">
                {busy ? 'Saving…' : message}
            </p>
            {error && <p role="alert">{error}</p>}
            {fallback && (
                <>
                    <label htmlFor="invitation-copy-fallback">
                        Invitation link
                    </label>
                    <input
                        id="invitation-copy-fallback"
                        readOnly
                        value={fallback}
                        onFocus={(event) => event.currentTarget.select()}
                        className="min-h-12 w-full rounded-lg border border-inverse-on-surface bg-surface p-3 text-on-surface"
                    />
                </>
            )}
        </main>
    );
};
