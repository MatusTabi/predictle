'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
import { createTournamentV2Schema } from '../contracts/v2';
import type { CreateTournamentV2Input } from '../contracts/v2.types';
import { createTournamentV2 } from '../actions/v2';
import { tournamentsQueryKey } from './query-identity';
import { submitTournamentForm } from './create-submission';

const fields = [
    {
        name: 'name',
        label: 'Tournament name',
        placeholder: 'Office Playoffs',
        maxLength: 200,
        type: 'text',
    },
    {
        name: 'category',
        label: 'Category',
        placeholder: 'Hockey',
        maxLength: 100,
        type: 'text',
    },
    {
        name: 'startDate',
        label: 'Start date and time (Europe/Bratislava)',
        placeholder: undefined,
        maxLength: undefined,
        type: 'datetime-local',
    },
] as const;

const CreateTournamentForm = () => {
    const form = useForm<CreateTournamentV2Input>({
        resolver: zodResolver(createTournamentV2Schema),
        defaultValues: {
            name: '',
            category: '',
            startDate: '',
            joiningMode: 'invite-only',
        },
    });

    const queryClient = useQueryClient();

    const { data: session } = useSession();

    const router = useRouter();

    const notify = useToast();

    const submit = form.handleSubmit(async (input) => {
        form.clearErrors('root');

        await submitTournamentForm(input, {
            create: createTournamentV2,
            fieldError: (field, message) =>
                form.setError(
                    field,
                    { type: 'server', message },
                    { shouldFocus: true },
                ),
            rootError: (message) => form.setError('root', { message }),
            invalidate: () =>
                queryClient.invalidateQueries(
                    {
                        queryKey: tournamentsQueryKey(
                            session?.user?.id ?? null,
                        ),
                    },
                    { throwOnError: true },
                ),
            navigate: (url) => router.push(url),
            refresh: () => router.refresh(),
            notify,
        });
    });

    return (
        <form
            onSubmit={submit}
            noValidate
            aria-busy={form.formState.isSubmitting}
            className="border border-inverse-on-surface rounded-lg p-5 sm:p-8 flex flex-col gap-5 max-w-2xl"
        >
            {fields.map(({ name, label, ...input }) => (
                <div key={name} className="flex flex-col gap-2">
                    <label
                        htmlFor={`tournament-${name}`}
                        className="font-medium"
                    >
                        {label}
                    </label>
                    <input
                        {...form.register(name)}
                        {...input}
                        id={`tournament-${name}`}
                        required
                        readOnly={form.formState.isSubmitting}
                        aria-invalid={Boolean(form.formState.errors[name])}
                        aria-describedby={
                            form.formState.errors[name]
                                ? `tournament-${name}-error`
                                : undefined
                        }
                        className="h-12 rounded-lg border border-inverse-on-surface bg-surface px-4 text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    />
                    {form.formState.errors[name] && (
                        <p id={`tournament-${name}-error`} role="alert">
                            {form.formState.errors[name]?.message}
                        </p>
                    )}
                </div>
            ))}
            <div className="flex flex-col gap-2">
                <label htmlFor="tournament-joiningMode" className="font-medium">
                    Who can join?
                </label>
                <select
                    {...form.register('joiningMode')}
                    id="tournament-joiningMode"
                    disabled={form.formState.isSubmitting}
                    aria-invalid={Boolean(form.formState.errors.joiningMode)}
                    aria-describedby="tournament-joiningMode-help tournament-joiningMode-error"
                    className="min-h-12 rounded-lg border border-inverse-on-surface bg-surface px-4 text-on-surface"
                >
                    <option value="invite-only">By invitation only</option>
                    <option value="open">Anyone signed in</option>
                </select>
                <p id="tournament-joiningMode-help">
                    You automatically join as the first participant. Every
                    participant can manage invitations and joining settings.
                </p>
                <p id="tournament-joiningMode-error" role="alert">
                    {form.formState.errors.joiningMode?.message}
                </p>
            </div>
            {form.formState.errors.root && (
                <p>{form.formState.errors.root.message}</p>
            )}
            <Button
                type="submit"
                disabled={form.formState.isSubmitting}
                className="mt-2 h-12 w-full px-6 font-semibold text-on-primary sm:w-fit"
            >
                {form.formState.isSubmitting
                    ? 'Creating…'
                    : 'Create tournament'}
            </Button>
        </form>
    );
};

export default CreateTournamentForm;
