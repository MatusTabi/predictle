import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import {
    bratislavaLocalToInstant,
    getMatchDayRange,
    getMatchStartState,
    isResultEntryEligible,
} from '@/features/matches/policy';

describe('canonical match instants', () => {
    test.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])(
        'host timezone %s cannot alter conversion or day boundaries',
        (timezone) => {
            const child = Bun.spawnSync(
                [
                    process.execPath,
                    '--no-env-file',
                    '-e',
                    `
            import { bratislavaLocalToInstant, getMatchDayRange } from './src/features/matches/policy';
            console.log(new Date(bratislavaLocalToInstant('2026-07-15T20:00')).toISOString());
            console.log(getMatchDayRange('2026-10-25').until - getMatchDayRange('2026-10-25').from);
        `,
                ],
                {
                    cwd: resolve(import.meta.dir, '../../..'),
                    env: { PATH: process.env.PATH, TZ: timezone },
                    stdout: 'pipe',
                    stderr: 'pipe',
                },
            );

            expect(child.exitCode).toBe(0);
            expect(child.stdout.toString().trim()).toBe(
                '2026-07-15T18:00:00.000Z\n90000000',
            );
        },
    );

    test.each([
        ['2026-01-15T20:00', '2026-01-15T19:00:00.000Z'],
        ['2026-07-15T20:00:30', '2026-07-15T18:00:30.000Z'],
    ])('Bratislava input %s has a unique UTC instant', (local, utc) => {
        expect(new Date(bratislavaLocalToInstant(local)).toISOString()).toBe(
            utc,
        );
    });

    test.each([
        '',
        '2026-02-30T12:00',
        '2026-07-15T25:00',
        '2026-07-15T20:00Z',
        '2026-03-29T02:30',
        '2026-10-25T02:30',
    ])('invalid, nonexistent or ambiguous input %s is rejected', (local) => {
        expect(() => bratislavaLocalToInstant(local)).toThrow();
    });

    test('kickoff is one instant with an exact lock/disclosure boundary', () => {
        const start = Date.parse('2026-07-15T18:00:00Z');

        expect(getMatchStartState(start, new Date(start - 1))).toBe('upcoming');
        expect(getMatchStartState(start, new Date(start))).toBe('started');
        expect(getMatchStartState(start, new Date(start + 1))).toBe('started');
        expect(getMatchStartState(null, new Date(start))).toBe('invalid');
        expect(getMatchStartState(NaN, new Date(start))).toBe('invalid');
        expect(getMatchStartState(start, new Date(NaN))).toBe('invalid');
    });

    test.each([
        ['2026-03-29', 23],
        ['2026-10-25', 25],
        ['2026-07-15', 24],
    ])('Bratislava day %s contains %s elapsed hours', (date, hours) => {
        const { from, until } = getMatchDayRange(date);

        expect(until - from).toBe(hours * 60 * 60 * 1000);
    });
});

describe('manual one-time final result', () => {
    test('four elapsed hours, not wall-clock hours, are required', () => {
        const match = {
            startsAt: Date.parse('2026-10-24T23:30:00Z'),
            homeScore: null,
            awayScore: null,
        };

        const eligibleAt = match.startsAt + 4 * 60 * 60 * 1000;

        expect(isResultEntryEligible(match, new Date(eligibleAt - 1))).toBe(
            false,
        );
        expect(isResultEntryEligible(match, new Date(eligibleAt))).toBe(true);
        expect(isResultEntryEligible(match, new Date(eligibleAt + 1))).toBe(
            true,
        );
        expect(isResultEntryEligible(match, new Date(NaN))).toBe(false);
        expect(
            isResultEntryEligible(
                { ...match, startsAt: null },
                new Date(eligibleAt),
            ),
        ).toBe(false);
        expect(
            isResultEntryEligible(
                { ...match, homeScore: 0, awayScore: 0 },
                new Date(eligibleAt),
            ),
        ).toBe(false);
    });
});
