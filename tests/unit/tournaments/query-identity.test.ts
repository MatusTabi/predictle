import { expect, test } from 'bun:test';
import {
    getOwnedInitialData,
    tournamentsQueryKey,
} from '@/features/tournaments/ui/query-identity';
import type { TournamentInitialDataV1 as TournamentInitialData } from '@/features/tournaments/contracts/v1';

test('personalized tournament cache keys isolate users and signed-out sessions', () => {
    expect(tournamentsQueryKey('alice')).toEqual([
        'tournaments',
        'v1',
        'alice',
    ]);
    expect(tournamentsQueryKey('alice')).not.toEqual(
        tournamentsQueryKey('bob'),
    );
    expect(tournamentsQueryKey(null)).not.toEqual(tournamentsQueryKey('alice'));
});

test('initial data cannot be reused for a different or unresolved session', () => {
    const initial: TournamentInitialData = {
        viewerId: 'alice',
        data: { activeTournaments: [], availableTournaments: [] },
    };

    expect(getOwnedInitialData(initial, 'alice', true)).toBe(initial.data);
    expect(getOwnedInitialData(initial, 'bob', true)).toBeUndefined();
    expect(getOwnedInitialData(initial, null, true)).toBeUndefined();
    expect(getOwnedInitialData(initial, 'alice', false)).toBeUndefined();
});

test('anonymous metadata can seed only the anonymous query', () => {
    const initial: TournamentInitialData = {
        viewerId: null,
        data: { activeTournaments: [], availableTournaments: [] },
    };

    expect(getOwnedInitialData(initial, null, true)).toBe(initial.data);
    expect(getOwnedInitialData(initial, 'alice', true)).toBeUndefined();
});
