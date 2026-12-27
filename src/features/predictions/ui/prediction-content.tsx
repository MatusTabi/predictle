'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Button } from '@/shared/ui/button';
import { CalendarNavigator } from '@/shared/ui/calendar-navigator';
import { PredictionCard } from './prediction-card';
import type { PredictionContentProps } from '../ui.types';

export const PredictionContent = ({
    tournamentSlug,
    date,
    result,
}: PredictionContentProps) => {
    const router = useRouter();

    const { data: session, status } = useSession();

    const [pending, startTransition] = useTransition();

    const viewerId = session?.user?.id ?? null;

    if (status === 'loading') {
        return <p role="status">Loading session…</p>;
    }

    if (result.ok && result.data.viewerId !== viewerId) {
        return (
            <p role="alert">Your session changed. Reload to continue safely.</p>
        );
    }

    return (
        <section className="flex flex-col gap-4" aria-busy={pending}>
            <CalendarNavigator
                value={date}
                onChange={(nextDate) => {
                    startTransition(() =>
                        router.push(
                            `/tournament/${tournamentSlug}/predictions?date=${nextDate}`,
                        ),
                    );
                }}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-on-surface/70">
                    Snapshot, not live. Refresh for current match and prediction
                    status.
                </p>
                <Button
                    type="button"
                    disabled={pending}
                    onClick={() => startTransition(() => router.refresh())}
                >
                    {pending ? 'Loading…' : 'Refresh'}
                </Button>
            </div>
            {pending && <p role="status">Loading current predictions…</p>}
            {!result.ok ? (
                <p
                    role="alert"
                    className="rounded-lg border border-inverse-on-surface p-6"
                >
                    {result.code === 'unavailable'
                        ? 'Match start times or the schedule are unavailable. Refresh before trying again.'
                        : 'Unable to load predictions. Check your session and tournament access, then refresh.'}
                </p>
            ) : result.data.matches.length === 0 ? (
                <p className="rounded-lg border border-inverse-on-surface p-8 text-on-surface/70">
                    No matches are scheduled for this tournament on this date.
                </p>
            ) : (
                <fieldset
                    disabled={pending}
                    className="grid min-w-0 gap-4 md:grid-cols-2"
                >
                    <legend className="sr-only">
                        Predictions for the selected date
                    </legend>
                    {result.data.matches.map((match) => (
                        <PredictionCard
                            key={JSON.stringify([
                                result.data.viewerId,
                                result.data.tournamentId,
                                match.id,
                                match.startsAt,
                                match.status,
                                match.homeScore,
                                match.awayScore,
                                match.userPrediction ?? null,
                            ])}
                            viewerId={result.data.viewerId}
                            tournamentId={result.data.tournamentId}
                            match={match}
                        />
                    ))}
                </fieldset>
            )}
        </section>
    );
};
