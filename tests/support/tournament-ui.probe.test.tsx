import { expect, mock, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider } from 'next-auth/react';
import type { ReactNode } from 'react';
import type { TournamentV1 } from '@/features/tournaments/contracts/v1';

// Static markup only. Isolated mocks avoid importing live Server Actions in Bun.
mock.module('server-only', () => ({}));
mock.module('next/navigation', () => ({
    useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
mock.module('../../src/features/tournaments/actions/v1', () => ({
    createTournamentV1: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
    getTournamentsV1: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
    joinTournamentV1: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
}));

const { CreateTournamentView, TournamentList } =
    await import('@/features/tournaments/ui');

const render = (children: ReactNode) =>
    renderToStaticMarkup(
        <SessionProvider
            session={{
                user: { id: 'alice', name: 'Alice' },
                expires: '2099-01-01T00:00:00Z',
            }}
        >
            <QueryClientProvider client={new QueryClient()}>
                {children}
            </QueryClientProvider>
        </SessionProvider>,
    );

test('creation markup has associated labels, field constraints and an explicit timezone', () => {
    const markup = render(<CreateTournamentView />);

    for (const field of ['name', 'category', 'startDate']) {
        expect(markup).toContain(`for="tournament-${field}"`);
        expect(markup).toContain(`id="tournament-${field}"`);
        expect(markup).toContain(`name="${field}"`);
    }

    expect(markup).toContain('Europe/Bratislava');
    expect(markup).toContain('type="datetime-local"');
    expect(markup).toContain('maxLength="200"');
    expect(markup).toContain('aria-busy="false"');
    expect(markup).toContain('Create tournament');
});

test('list markup renders truthful started, upcoming and unavailable status', () => {
    const row: TournamentV1 = {
        id: 'one',
        slug: 'one',
        title: 'One Cup',
        category: 'football',
        isLive: true,
        startStatus: 'started',
        players: 1,
    };
    const markup = render(
        <TournamentList
            viewerId="alice"
            activeTournaments={[
                row,
                { ...row, id: 'two', isLive: false, startStatus: 'upcoming' },
                { ...row, id: 'three', isLive: false, startStatus: 'invalid' },
            ]}
            availableTournaments={[]}
        />,
    );

    expect(markup).toContain('Started');
    expect(markup).toContain('Upcoming');
    expect(markup).toContain('Start unavailable');
    expect(markup).not.toContain('In 6 days');
});

test('empty list markup distinguishes participation from creating a tournament', () => {
    const markup = render(
        <TournamentList
            viewerId="alice"
            activeTournaments={[]}
            availableTournaments={[]}
        />,
    );

    expect(markup).toContain(
        'Creating a tournament does not automatically join it.',
    );
    expect(markup).toContain('No tournaments available. Create your own!');
});
