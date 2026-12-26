import { expect, mock, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider } from 'next-auth/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/shared/ui/toast';
import type {
    TournamentV2,
    TournamentDetailV2,
} from '@/features/tournaments/contracts/v2';

// Static markup only. Isolated mocks avoid importing live Server Actions in Bun.
mock.module('server-only', () => ({}));
mock.module('next/navigation', () => ({
    useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
mock.module('../../src/features/tournaments/actions/v2', () => ({
    createTournamentV2: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
    getTournamentsV2: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
    joinTournamentV2: async () => ({
        ok: false,
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
    }),
    createInvitationV2: async () => ({ ok: false }),
    revokeInvitationV2: async () => ({ ok: false }),
    updateTournamentSettingsV2: async () => ({ ok: false }),
    joinInvitationV2: async () => ({ ok: false }),
    signInForInvitationV2: async () => ({ ok: false }),
}));

mock.module('../../src/features/tournaments/actions/v3', () => ({
    createInvitationV3: async () => ({ ok: false }),
    updateTournamentSettingsV3: async () => ({ ok: false }),
}));

const {
    CreateTournamentView,
    TournamentList,
    TournamentSettingsForm,
    InvitationView,
} = await import('@/features/tournaments/ui');

const render = (children: ReactNode) =>
    renderToStaticMarkup(
        <SessionProvider
            session={{
                user: { id: 'alice', name: 'Alice' },
                expires: '2099-01-01T00:00:00Z',
            }}
        >
            <QueryClientProvider client={new QueryClient()}>
                <ToastProvider>{children}</ToastProvider>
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
    const row: TournamentV2 = {
        id: 'one',
        slug: 'one',
        title: 'One Cup',
        category: 'football',
        isLive: true,
        startStatus: 'started',
        players: 1,
        joiningMode: 'open',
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
        'Creating a tournament automatically joins you as its first participant.',
    );
    expect(markup).toContain('No tournaments available. Create your own!');
});

const privateTournament: TournamentDetailV2 = {
    id: 'cup',
    slug: 'invite',
    title: 'Private Cup',
    category: 'hockey',
    startDate: '2026-07-16T20:00',
    startStatus: 'upcoming',
    isLive: false,
    players: 1,
    joiningMode: 'invite-only',
};

test('invitation markup requires explicit joining and explains the sign-in return', () => {
    const token = 'a'.repeat(64);
    const anonymous = render(
        <InvitationView
            token={token}
            tournament={privateTournament}
            signedIn={false}
            isParticipant={false}
        />,
    );
    const authenticated = render(
        <InvitationView
            token={token}
            tournament={privateTournament}
            signedIn
            isParticipant={false}
        />,
    );

    expect(anonymous).toContain('Sign in with Google');
    expect(anonymous).toContain('return here to confirm joining');
    expect(authenticated).toContain('Join tournament');
    expect(authenticated).not.toContain('Sign in with Google');
    expect(authenticated).toContain('Joining requires your confirmation');
});

test('unavailable invitations have no tournament metadata or join control', () => {
    const markup = render(
        <InvitationView
            token="invalid"
            tournament={null}
            signedIn={false}
            isParticipant={false}
        />,
    );

    expect(markup).toContain('Invitation unavailable');
    expect(markup).not.toContain('Private Cup');
    expect(markup).not.toContain('Join tournament');
});

test('participant settings markup has accessible mode control, expiry and lifecycle controls', () => {
    const markup = render(
        <TournamentSettingsForm
            tournament={privateTournament}
            settings={{
                tournamentId: 'cup',
                joiningMode: 'invite-only',
                invitation: {
                    token: 'a'.repeat(64),
                    expiresAt: Date.parse('2026-07-16T18:00Z'),
                },
            }}
        />,
    );

    expect(markup).toContain('for="joining-mode"');
    expect(markup).toContain('id="joining-mode"');
    expect(markup).toContain('Copy link');
    expect(markup).toContain('Reset invitation');
    expect(markup).not.toContain('Revoke invitation');
    expect(markup).not.toContain('Europe/Bratislava');
    expect(markup).toContain('id="invitation-link"');
    expect(markup).toContain('Preparing invitation link');
});
