import { describe, expect, test } from 'bun:test';
import { createClock } from '../../support/clock';
import { hasPredictionDeadlinePassed } from '@/backend/predictions/deadline';

describe('deadline policy for explicit instants', () => {
    test.each(['2026-01-15T20:00:00+01:00', '2026-07-15T20:00:00+02:00'])(
        'locks exactly at %s regardless of local timezone',
        (start) => {
            const startsAt = new Date(start);
            const clock = createClock(new Date(startsAt.getTime() - 1));

            expect(hasPredictionDeadlinePassed(startsAt, clock.now())).toBe(
                false,
            );

            clock.advance(1);

            expect(hasPredictionDeadlinePassed(startsAt, clock.now())).toBe(
                true,
            );

            clock.advance(1);

            expect(hasPredictionDeadlinePassed(startsAt, clock.now())).toBe(
                true,
            );
        },
    );

    test('equivalent offsets identify the same cutoff', () => {
        expect(
            hasPredictionDeadlinePassed(
                new Date('2026-07-15T20:00:00+02:00'),
                new Date('2026-07-15T18:00:00Z'),
            ),
        ).toBe(true);
    });
});

describe('legacy characterization, not approved validation policy', () => {
    test('invalid dates preserve the previous comparison behavior', () => {
        expect(
            hasPredictionDeadlinePassed(
                new Date('invalid'),
                new Date('2026-07-15T18:00:00Z'),
            ),
        ).toBe(false);
    });
});
