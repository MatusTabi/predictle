import { describe, expect, test } from 'bun:test';
import { toBratislavaDateTime } from '@/backend/matches/start-time';
import {
    bratislavaLocalToInstant,
    getMatchStartState,
} from '@/features/matches/policy';

describe('Bratislava conversion and canonical match-start policy', () => {
    test.each([
        ['2026-01-15', '19:00:00', '2026-01-15T17:59:59.999Z', 'upcoming'],
        ['2026-01-15', '19:00:00', '2026-01-15T18:00:00.000Z', 'started'],
        ['2026-01-15', '19:00:00', '2026-01-15T18:00:00.001Z', 'started'],
        ['2026-07-15', '20:00', '2026-07-15T17:59:59.999Z', 'upcoming'],
        ['2026-07-15', '20:00', '2026-07-15T18:00:00.000Z', 'started'],
        ['2026-07-15', '20:00', '2026-07-15T18:00:00.001Z', 'started'],
        ['2026-07-16', '00:00:00', '2026-07-15T21:59:59.999Z', 'upcoming'],
        ['2026-07-16', '00:00:00', '2026-07-15T22:00:00.000Z', 'started'],
    ] as const)('%s %s at %s is %s', (date, time, now, expected) => {
        expect(
            getMatchStartState(
                bratislavaLocalToInstant(`${date}T${time}`),
                new Date(now),
            ),
        ).toBe(expected);
    });

    test('midnight projection uses hour 00 and the next date', () => {
        expect(toBratislavaDateTime(new Date('2026-07-15T22:30:00Z'))).toEqual({
            date: '2026-07-16',
            time: '00:30:00',
        });
    });

    test.each([
        ['not-a-date', '20:00:00'],
        ['2026-02-30', '20:00:00'],
        ['2026-07-15', '24:00:00'],
        ['2026-07-15', '20:61:00'],
        ['2026-07-15', '20:00:00Z'],
        ['2026-07-15', ''],
    ])('invalid stored timestamp %s %s fails closed', (date, time) => {
        expect(() => bratislavaLocalToInstant(`${date}T${time}`)).toThrow();
    });

    test('invalid clock fails closed', () => {
        expect(
            getMatchStartState(
                bratislavaLocalToInstant('2026-07-15T20:00'),
                new Date(NaN),
            ),
        ).toBe('invalid');
    });
});
