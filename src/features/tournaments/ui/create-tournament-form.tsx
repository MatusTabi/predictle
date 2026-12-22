'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/ui/button';
import { createTournamentV1Schema } from '../contracts/v1';
import type { CreateTournamentV1Input } from '../contracts/v1.types';
import { createTournamentV1 } from '../actions/v1';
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
    const form = useForm<CreateTournamentV1Input>({
        resolver: zodResolver(createTournamentV1Schema),
        defaultValues: { name: '', category: '', startDate: '' },
    });

    const queryClient = useQueryClient();

    const { data: session } = useSession();

    const router = useRouter();

    const submit = form.handleSubmit(async (input) => {
        form.clearErrors('root');

        await submitTournamentForm(input, {
            create: createTournamentV1,
            fieldError: (field, message) =>
                form.setError(
                    field,
                    { type: 'server', message },
                    { shouldFocus: true },
                ),
            rootError: (message) => form.setError('root', { message }),
            invalidate: () =>
                queryClient.invalidateQueries({
                    queryKey: tournamentsQueryKey(session?.user?.id ?? null),
                }),
            navigate: (url) => router.push(url),
            refresh: () => router.refresh(),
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
            {form.formState.errors.root && (
                <p role="alert">{form.formState.errors.root.message}</p>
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
