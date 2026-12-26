import { describe, expect, mock, test } from 'bun:test';
import { createScoringCronHandler } from '@/backend/scoring/cron';

describe('scoring cron boundary', () => {
    test.each([undefined, '', '   '])(
        'missing/blank configuration %s never scores',
        async (secret) => {
            const score = mock(async () => ({
                finishedPredictions: 1,
                updatedParticipants: 1,
            }));
            const handler = createScoringCronHandler({
                getSecret: () => secret,
                score,
            });
            const response = await handler(
                new Request('https://example.invalid/api/cron/score'),
            );

            expect(response.status).toBe(503);
            expect(score).not.toHaveBeenCalled();
        },
    );

    test.each([null, 'Bearer wrong', 'token', 'bearer fixture-secret'])(
        'invalid authorization %s never scores',
        async (authorization) => {
            const score = mock(async () => ({
                finishedPredictions: 1,
                updatedParticipants: 1,
            }));
            const handler = createScoringCronHandler({
                getSecret: () => 'fixture-secret',
                score,
            });
            const response = await handler(
                new Request('https://example.invalid/api/cron/score', {
                    headers: authorization ? { authorization } : {},
                }),
            );

            expect(response.status).toBe(401);
            expect(score).not.toHaveBeenCalled();
        },
    );

    test('valid authorization calls the existing scoring implementation once', async () => {
        const score = mock(async () => ({
            finishedPredictions: 3,
            updatedParticipants: 2,
        }));
        const response = await createScoringCronHandler({
            getSecret: () => 'fixture-secret',
            score,
        })(
            new Request('https://example.invalid/api/cron/score', {
                headers: { authorization: 'Bearer fixture-secret' },
            }),
        );

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
            message: 'Scoring completed successfully',
            finishedPredictions: 3,
            updatedParticipants: 2,
        });
        expect(score).toHaveBeenCalledTimes(1);
    });

    test('scoring failures disclose no internal error', async () => {
        const handler = createScoringCronHandler({
            getSecret: () => 'fixture-secret',
            score: async () => {
                throw new Error('database token must not be echoed');
            },
        });
        const response = await handler(
            new Request('https://example.invalid/api/cron/score', {
                headers: { authorization: 'Bearer fixture-secret' },
            }),
        );

        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ message: 'Scoring failed' });
    });
});
