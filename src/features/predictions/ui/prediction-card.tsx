'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
import { formScoreSchema } from '@/shared/validation';
import { submitPredictionV2 } from '../actions/v2';
import type { PredictionResultV2 } from '../contracts/v2';
import type { PredictionCardProps, PredictionFormValues } from '../ui.types';

const formSchema = z.object({
    homeScore: formScoreSchema,
    awayScore: formScoreSchema,
});

const inputClassName =
    'min-h-12 w-full rounded-lg border border-inverse-on-surface bg-surface px-3 text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export const PredictionCard = ({
    viewerId,
    tournamentId,
    match,
}: PredictionCardProps) => {
    const form = useForm<PredictionFormValues>({
        resolver: zodResolver(formSchema, undefined, { raw: true }),
        defaultValues: {
            homeScore: match.userPrediction?.homeScore.toString() ?? '',
            awayScore: match.userPrediction?.awayScore.toString() ?? '',
        },
    });

    const [saved, setSaved] = useState(match.userPrediction);

    const [editing, setEditing] = useState(!match.predicted);

    const mutation = useMutation({
        mutationKey: ['predictions', 'v2', viewerId, tournamentId, match.id],
        mutationFn: submitPredictionV2,
        retry: false,
    });

    const queryClient = useQueryClient();

    const notify = useToast();

    const router = useRouter();

    const locked = match.status !== 'upcoming';

    const pending = form.formState.isSubmitting;

    const submit = form.handleSubmit(async (values) => {
        if (locked || !editing) {
            return;
        }

        const scores = formSchema.parse(values);

        let result: PredictionResultV2;

        try {
            result = await mutation.mutateAsync({
                tournamentId,
                matchId: match.id,
                ...scores,
            });
        } catch {
            notify({
                title: 'Unable to confirm the prediction. Refresh before retrying.',
                variant: 'error',
            });

            return;
        }

        if (!result.ok) {
            let handledFieldError = false;

            for (const field of ['homeScore', 'awayScore'] as const) {
                const message = result.fieldErrors?.[field];

                if (message) {
                    form.setError(field, { message }, { shouldFocus: true });
                    handledFieldError = true;
                }
            }

            if (!handledFieldError) {
                notify({ title: result.message, variant: 'error' });
            }

            return;
        }

        if (
            result.data.viewerId !== viewerId ||
            result.data.tournamentId !== tournamentId ||
            result.data.matchId !== match.id
        ) {
            notify({
                title: 'Your session changed. Reload before continuing.',
                variant: 'warning',
            });

            return;
        }

        setSaved({
            homeScore: result.data.homeScore,
            awayScore: result.data.awayScore,
        });
        setEditing(false);
        form.reset({
            homeScore: String(result.data.homeScore),
            awayScore: String(result.data.awayScore),
        });

        let refreshWarning = result.refreshWarning === true;

        try {
            await queryClient.invalidateQueries(
                { queryKey: ['tournaments', 'v2', viewerId] },
                { throwOnError: true },
            );
        } catch {
            refreshWarning = true;
        }

        try {
            router.refresh();
        } catch {
            refreshWarning = true;
        }

        notify({
            title: 'Prediction saved.',
            description: refreshWarning
                ? 'Saved, but some data could not refresh. Refresh the page before making further changes.'
                : undefined,
            variant: refreshWarning ? 'warning' : 'success',
        });
    });

    return (
        <form
            noValidate
            onSubmit={submit}
            aria-busy={pending}
            className="flex min-w-0 flex-col gap-4 rounded-lg border border-inverse-on-surface bg-primary-container p-5"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{match.startTime.slice(0, 5)} · Europe/Bratislava</span>
                <span className="rounded-lg bg-secondary px-3 py-2 text-on-secondary">
                    {match.status === 'closed'
                        ? 'FINISHED'
                        : match.status === 'started'
                          ? 'STARTED'
                          : match.status === 'unavailable'
                            ? 'Start unavailable'
                            : saved
                              ? 'PREDICTED'
                              : 'OPEN'}
                </span>
            </div>
            <h2 className="text-center font-semibold">
                {match.homeTeam} — {match.awayTeam}
            </h2>
            {match.status === 'closed' && (
                <p className="text-center font-semibold">
                    Final result: {match.homeScore} – {match.awayScore}
                </p>
            )}
            <div className="grid grid-cols-2 gap-3">
                {(['homeScore', 'awayScore'] as const).map((field) => {
                    const id = `prediction-${match.id}-${field}`;

                    const error = form.formState.errors[field];

                    return (
                        <div
                            key={field}
                            className="flex min-w-0 flex-col gap-2"
                        >
                            <label htmlFor={id} className="text-sm">
                                {field === 'homeScore'
                                    ? match.homeTeam
                                    : match.awayTeam}{' '}
                                prediction
                            </label>
                            <input
                                {...form.register(field)}
                                id={id}
                                inputMode="numeric"
                                required
                                readOnly={locked || !editing || pending}
                                aria-invalid={Boolean(error)}
                                aria-describedby={
                                    error ? `${id}-error` : undefined
                                }
                                className={inputClassName}
                            />
                            {error && (
                                <p
                                    role="alert"
                                    id={`${id}-error`}
                                    className="text-sm"
                                >
                                    Enter a nonnegative whole-number score.
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
            <p className="text-center text-sm text-on-surface/70">
                {saved
                    ? `Your prediction: ${saved.homeScore} – ${saved.awayScore}`
                    : 'Not predicted'}
            </p>
            {locked ? (
                <Button type="button" disabled>
                    Predictions closed
                </Button>
            ) : !editing ? (
                <Button type="button" onClick={() => setEditing(true)}>
                    Edit prediction
                </Button>
            ) : (
                <Button type="submit" disabled={pending}>
                    {pending
                        ? 'Saving…'
                        : saved
                          ? 'Save prediction'
                          : 'Submit prediction'}
                </Button>
            )}
        </form>
    );
};
