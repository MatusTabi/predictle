import { describe, expect, test } from 'bun:test';
import {
    predictionDayV2Schema,
    submitPredictionV2Schema,
} from '@/features/predictions/contracts/v2';

const input = {
    tournamentId: 'cup',
    matchId: 'match',
    homeScore: 0,
    awayScore: 0,
};

describe('prediction v2 server contract', () => {
    test('accepts a scoreless prediction and explicit tournament context', () => {
        expect(submitPredictionV2Schema.parse(input)).toEqual(input);
    });

    test.each([-1, 0.5, Infinity, NaN, '', '2', null, undefined])(
        'rejects invalid score %s',
        (homeScore) => {
            expect(
                submitPredictionV2Schema.safeParse({ ...input, homeScore })
                    .success,
            ).toBe(false);
        },
    );

    test('does not accept user identity or omit tournament context', () => {
        expect(
            submitPredictionV2Schema.safeParse({ ...input, userId: 'alice' })
                .success,
        ).toBe(false);
        expect(
            submitPredictionV2Schema.safeParse({
                matchId: 'match',
                homeScore: 0,
                awayScore: 0,
            }).success,
        ).toBe(false);
    });

    test('validates day context without machine-local date interpretation', () => {
        expect(
            predictionDayV2Schema.safeParse({
                tournamentId: 'cup',
                date: '2026-02-30',
            }).success,
        ).toBe(false);
        expect(
            predictionDayV2Schema.safeParse({
                tournamentId: 'cup',
                date: '2026-07-15',
            }).success,
        ).toBe(true);
    });
});
