'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { createTournamentMatchV2, endTournamentMatchV2 } from '../actions/v2';
import { createMatchV2Schema, endMatchV2Schema } from '../contracts/v2';
import type {
    CreateMatchV2Input,
    EndMatchV2Input,
    MatchMutationV2,
} from '../contracts/v2';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
import type {
    AddMatchFormProps,
    MatchResultFormProps,
} from './match-management.types';

const inputClassName =
    'h-12 w-full rounded-lg border border-inverse-on-surface bg-surface px-4 text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export const AddMatchForm = ({ tournamentSlug }: AddMatchFormProps) => {
    const form = useForm<CreateMatchV2Input>({
        resolver: zodResolver(createMatchV2Schema),
        defaultValues: {
            slug: tournamentSlug,
            homeTeam: '',
            awayTeam: '',
            startsAtLocal: '',
        },
    });

    const notify = useToast();

    const router = useRouter();

    const submit = form.handleSubmit(async (input) => {
        let result: MatchMutationV2;

        try {
            result = await createTournamentMatchV2(input);
        } catch {
            notify({
                title: 'Unable to confirm the new match. Refresh before retrying.',
                variant: 'error',
            });

            return;
        }

        if (!result.ok) {
            for (const field of [
                'homeTeam',
                'awayTeam',
                'startsAtLocal',
            ] as const) {
                const message = result.fieldErrors?.[field];

                if (message) {
                    form.setError(field, { message }, { shouldFocus: true });
                }
            }

            notify({ title: result.message, variant: 'error' });

            return;
        }

        form.reset();
        notify({
            title: 'Match added.',
            description: result.refreshWarning
                ? 'Saved, but some data could not refresh. Refresh before adding another match.'
                : undefined,
            variant: result.refreshWarning ? 'warning' : 'success',
        });
        router.refresh();
    });

    return (
        <form
            noValidate
            onSubmit={submit}
            aria-busy={form.formState.isSubmitting}
            className="flex w-full flex-col gap-5 rounded-lg border border-inverse-on-surface p-5 sm:p-8 lg:w-1/2"
        >
            <input type="hidden" {...form.register('slug')} />
            {(['homeTeam', 'awayTeam', 'startsAtLocal'] as const).map(
                (field) => {
                    const label =
                        field === 'homeTeam'
                            ? 'Home team'
                            : field === 'awayTeam'
                              ? 'Away team'
                              : 'Start date and time (Europe/Bratislava)';

                    return (
                        <div
                            key={field}
                            className="flex flex-col gap-2 font-medium"
                        >
                            <label htmlFor={`add-match-${field}`}>
                                {label}
                            </label>
                            <input
                                {...form.register(field)}
                                id={`add-match-${field}`}
                                required
                                type={
                                    field === 'startsAtLocal'
                                        ? 'datetime-local'
                                        : 'text'
                                }
                                maxLength={
                                    field === 'startsAtLocal' ? undefined : 100
                                }
                                readOnly={form.formState.isSubmitting}
                                aria-invalid={Boolean(
                                    form.formState.errors[field],
                                )}
                                aria-describedby={
                                    form.formState.errors[field]
                                        ? `add-match-${field}-error`
                                        : undefined
                                }
                                className={inputClassName}
                            />
                            {form.formState.errors[field] && (
                                <p
                                    id={`add-match-${field}-error`}
                                    role="alert"
                                    className="text-sm"
                                >
                                    {form.formState.errors[field]?.message}
                                </p>
                            )}
                        </div>
                    );
                },
            )}
            <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="mt-auto min-h-12 w-full px-6 font-semibold sm:w-fit"
            >
                {form.formState.isSubmitting ? 'Adding…' : 'Add match'}
            </Button>
        </form>
    );
};

export const MatchResultForm = ({
    tournamentSlug,
    match,
}: MatchResultFormProps) => {
    const form = useForm<EndMatchV2Input>({
        resolver: zodResolver(endMatchV2Schema, undefined, {
            raw: true,
        }),
        defaultValues: {
            slug: tournamentSlug,
            matchId: match.id,
            homeScore: '',
            awayScore: '',
        },
    });

    const [saved, setSaved] = useState(false);

    const notify = useToast();

    const router = useRouter();

    const submit = form.handleSubmit(async (input) => {
        if (saved) {
            return;
        }

        let result: MatchMutationV2;

        try {
            result = await endTournamentMatchV2(input);
        } catch {
            notify({
                title: 'Unable to confirm the result. Refresh before retrying.',
                variant: 'error',
            });

            return;
        }

        if (!result.ok) {
            for (const field of ['homeScore', 'awayScore'] as const) {
                const message = result.fieldErrors?.[field];

                if (message) {
                    form.setError(field, { message }, { shouldFocus: true });
                }
            }

            notify({ title: result.message, variant: 'error' });

            return;
        }

        setSaved(true);
        notify({
            title: 'Match result saved.',
            description: result.refreshWarning
                ? 'Saved, but some data could not refresh. Refresh the page to see the result.'
                : undefined,
            variant: result.refreshWarning ? 'warning' : 'success',
        });
        router.refresh();
    });

    return (
        <form
            noValidate
            onSubmit={submit}
            aria-busy={form.formState.isSubmitting}
            className="flex min-h-64 shrink-0 flex-col rounded-lg border border-inverse-on-surface bg-primary-container p-4 text-on-surface sm:min-h-40"
        >
            <input type="hidden" {...form.register('slug')} />
            <input type="hidden" {...form.register('matchId')} />
            <h3 className="mb-3 text-center font-medium">
                {match.homeTeam} – {match.awayTeam}
            </h3>
            <div className="grid grid-cols-2 gap-3">
                {(['homeScore', 'awayScore'] as const).map((field) => (
                    <div key={field} className="flex min-w-0 flex-col gap-2">
                        <label
                            htmlFor={`${match.id}-${field}`}
                            className="text-sm"
                        >
                            {field === 'homeScore'
                                ? 'Home score'
                                : 'Away score'}
                        </label>
                        <input
                            {...form.register(field)}
                            id={`${match.id}-${field}`}
                            required
                            inputMode="numeric"
                            readOnly={saved || form.formState.isSubmitting}
                            aria-invalid={Boolean(form.formState.errors[field])}
                            aria-describedby={
                                form.formState.errors[field]
                                    ? `${match.id}-${field}-error`
                                    : undefined
                            }
                            className={inputClassName}
                            placeholder="0"
                        />
                        {form.formState.errors[field] && (
                            <p
                                id={`${match.id}-${field}-error`}
                                role="alert"
                                className="text-sm"
                            >
                                {form.formState.errors[field]?.message}
                            </p>
                        )}
                    </div>
                ))}
            </div>
            <p className="my-3 text-center text-sm text-on-surface/70">
                {match.date} {match.startTime.slice(0, 5)}
            </p>
            <Button
                type="submit"
                disabled={saved || form.formState.isSubmitting}
                className="mt-auto min-h-12 w-full bg-tertiary-container text-on-tertiary-container"
            >
                {saved
                    ? 'Result saved'
                    : form.formState.isSubmitting
                      ? 'Saving…'
                      : 'End match'}
            </Button>
        </form>
    );
};
