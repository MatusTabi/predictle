import { expect, test } from 'bun:test';
import { submitTournamentForm } from '@/features/tournaments/ui/create-submission';
import type { CreateSubmissionDependencies } from '@/features/tournaments/ui/create-submission.types';
import type { TournamentDetailV2 } from '@/features/tournaments/contracts/v2';

const input = {
    name: 'New Cup',
    category: 'football',
    startDate: '2026-07-16T20:00',
};

test('server field errors preserve form state without invalidation or navigation', async () => {
    const calls: string[] = [];
    const dependencies: CreateSubmissionDependencies = {
        create: async () => ({
            ok: false,
            code: 'INVALID_INPUT',
            message: 'Check the fields.',
            fieldErrors: { name: 'Enter a name.' },
        }),
        fieldError: (field, message) => {
            calls.push(`${field}:${message}`);
        },
        rootError: (message) => {
            calls.push(message);
        },
        invalidate: async () => {
            calls.push('invalidate');
        },
        navigate: (url) => {
            calls.push(url);
        },
        refresh: () => {
            calls.push('refresh');
        },
    };

    await submitTournamentForm(input, dependencies);

    expect(calls).toEqual(['name:Enter a name.', 'Check the fields.']);
    expect(input.name).toBe('New Cup');
});

const created: TournamentDetailV2 = {
    id: 'new',
    slug: 'new-cup',
    title: 'New Cup',
    category: 'football',
    startDate: input.startDate,
    isLive: false,
    startStatus: 'upcoming',
    players: 1,
    joiningMode: 'invite-only',
};

const dependenciesFor = (
    calls: string[],
    create: CreateSubmissionDependencies['create'],
): CreateSubmissionDependencies => ({
    create,
    fieldError: (field) => {
        calls.push(`field:${field}`);
    },
    rootError: (message) => {
        calls.push(message);
    },
    invalidate: async () => {
        calls.push('invalidate');
    },
    navigate: (url) => {
        calls.push(url);
    },
    refresh: () => {
        calls.push('refresh');
    },
});

test('successful creation refreshes owned data before navigation', async () => {
    const calls: string[] = [];

    await submitTournamentForm(
        input,
        dependenciesFor(calls, async (submitted) => {
            expect(submitted).toBe(input);
            calls.push('create');

            return { ok: true, data: created };
        }),
    );

    expect(calls).toEqual([
        'create',
        'invalidate',
        '/tournament/new-cup',
        'refresh',
    ]);
});

test('transport errors report an unknown outcome without refreshing or retrying', async () => {
    const calls: string[] = [];

    await submitTournamentForm(
        input,
        dependenciesFor(calls, async () => {
            throw new Error('synthetic-private-transport');
        }),
    );

    expect(calls).toEqual([
        'Unable to confirm tournament creation. Refresh before retrying.',
    ]);
});

test('cache refresh failure after a committed creation still navigates without inviting a duplicate write', async () => {
    const calls: string[] = [];
    const dependencies = dependenciesFor(calls, async () => ({
        ok: true,
        data: created,
    }));

    dependencies.invalidate = async () => {
        throw new Error('cache unavailable');
    };

    await submitTournamentForm(input, dependencies);

    expect(calls).toEqual([
        'Tournament created. The list could not refresh; opening the tournament.',
        '/tournament/new-cup',
        'refresh',
    ]);
});
