import { expect, mock, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ToastProvider } from '@/shared/ui/toast';
import type { MatchV2 } from '@/features/matches/contracts/v2';
import type { PredictionBoardMatchV2 } from '@/features/matches/contracts/v2.types';

mock.module('next/navigation', () => ({
    useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
mock.module('../../src/features/matches/actions/v2', () => ({
    createTournamentMatchV2: async () => ({ ok: false }),
    endTournamentMatchV2: async () => ({ ok: false }),
}));
mock.module('../../backend/predictions/mutation', () => ({
    useSubmitPredictionMutation: () => ({ mutate: () => {}, isPending: false }),
}));

const { AddMatchForm, MatchResultForm, TournamentMatchesContent } =
    await import('@/features/matches/ui');

const { default: MatchCard } =
    await import('../../components/card/matches/match');

const match: MatchV2 = {
    id: 'm',
    homeTeam: 'Home',
    awayTeam: 'Away',
    homeScore: null,
    awayScore: null,
    startsAt: '2026-07-15T18:00:00.000Z',
    date: '2026-07-15',
    startTime: '20:00:00',
    status: 'started',
    hasStarted: true,
    hasEnded: false,
    isLive: false,
    predicted: false,
};

test('v2 forms expose labeled Bratislava input and explicit manual final-score submission', () => {
    const creation = renderToStaticMarkup(
        <ToastProvider>
            <AddMatchForm tournamentSlug="cup" />
        </ToastProvider>,
    );

    for (const field of ['homeTeam', 'awayTeam', 'startsAtLocal']) {
        expect(creation).toContain(`for="add-match-${field}"`);
        expect(creation).toContain(`name="${field}"`);
    }

    expect(creation).toContain('Europe/Bratislava');
    expect(creation).toContain('type="datetime-local"');
    expect(creation).not.toContain('externalId');

    const result = renderToStaticMarkup(
        <ToastProvider>
            <MatchResultForm tournamentSlug="cup" match={match} />
        </ToastProvider>,
    );

    expect(result).toContain('for="m-homeScore"');
    expect(result).toContain('for="m-awayScore"');
    expect(result).toContain('End match');
    expect(result).toContain('aria-busy="false"');
    expect(result).not.toContain('Edit result');
});

test('match list distinguishes unrecorded scores from recorded 0:0 and hides the prediction table', () => {
    const boardMatch: PredictionBoardMatchV2 = {
        id: match.id,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        homeScore: null,
        awayScore: null,
        startsAt: match.startsAt,
        date: match.date,
        startTime: match.startTime,
        status: 'started',
        hasEnded: false,
        predictionsVisible: false,
        predictions: [],
    };

    const open = renderToStaticMarkup(
        <TournamentMatchesContent
            tournamentSlug="cup"
            selectedDate="2026-07-15"
            days={[{ date: '2026-07-15', matches: [boardMatch] }]}
            participants={[]}
        />,
    );

    expect(open).toContain('hidden until');
    expect(open).not.toContain('0 - 0');
    expect(open).toContain('aria-label="Previous day"');
    expect(open).toContain('aria-label="Next day"');
    expect(open).toContain('July 15, 2026');

    const closed = renderToStaticMarkup(
        <TournamentMatchesContent
            tournamentSlug="cup"
            selectedDate="2026-07-15"
            days={[
                {
                    date: '2026-07-15',
                    matches: [
                        {
                            ...boardMatch,
                            hasEnded: true,
                            status: 'closed',
                            homeScore: 0,
                            awayScore: 0,
                        },
                    ],
                },
            ]}
            participants={[]}
        />,
    );

    expect(closed).toContain('0 - 0');
});

test('prediction-card adaptation never infers Finished from elapsed time or claims live data', () => {
    const started = renderToStaticMarkup(
        <MatchCard match={{ ...match, externalId: 'legacy' }} />,
    );

    expect(started).toContain('STARTED');
    expect(started).not.toContain('FINISHED');
    expect(started).not.toContain('LIVE');

    const closed = renderToStaticMarkup(
        <MatchCard
            match={{
                ...match,
                externalId: 'legacy',
                hasEnded: true,
                homeScore: 0,
                awayScore: 0,
            }}
        />,
    );

    expect(closed).toContain('FINISHED');
    expect(closed).not.toContain('STARTED');
});
