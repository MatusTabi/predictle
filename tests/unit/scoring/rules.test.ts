import { describe, expect, test } from 'bun:test';
import { calculatePredictionAward } from '@/backend/scoring/rules';

describe('scoring policy: non-stacking 3/1/0 awards', () => {
    test.each([
        [2, 1],
        [1, 2],
        [2, 2],
        [0, 0],
    ])('exact %i:%i earns only three points', (homeScore, awayScore) => {
        const score = { homeScore, awayScore };

        expect(calculatePredictionAward(score, score)).toEqual({
            correctScores: 1,
            correctWinners: 0,
            points: 3,
        });
    });

    test.each([
        [3, 0, 2, 1],
        [0, 3, 1, 2],
        [1, 1, 0, 0],
        [0, 0, 2, 2],
    ])(
        'correct outcome %i:%i against %i:%i earns one point',
        (ph, pa, rh, ra) => {
            expect(
                calculatePredictionAward(
                    { homeScore: ph, awayScore: pa },
                    { homeScore: rh, awayScore: ra },
                ),
            ).toEqual({ correctScores: 0, correctWinners: 1, points: 1 });
        },
    );

    test.each([
        [2, 0, 0, 2],
        [0, 2, 2, 0],
        [1, 1, 1, 0],
        [1, 0, 1, 1],
    ])(
        'wrong outcome %i:%i against %i:%i earns zero points',
        (ph, pa, rh, ra) => {
            expect(
                calculatePredictionAward(
                    { homeScore: ph, awayScore: pa },
                    { homeScore: rh, awayScore: ra },
                ),
            ).toEqual({ correctScores: 0, correctWinners: 0, points: 0 });
        },
    );
});
