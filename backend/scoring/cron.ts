import type { CronDependencies } from './cron.types';

export const createScoringCronHandler =
    ({ getSecret, score }: CronDependencies) =>
    async (request: Request): Promise<Response> => {
        const secret = getSecret();

        if (!secret?.trim()) {
            return Response.json(
                { message: 'Scoring is unavailable.' },
                { status: 503 },
            );
        }

        if (request.headers.get('authorization') !== `Bearer ${secret}`) {
            return Response.json({ message: 'Unauthorized' }, { status: 401 });
        }

        try {
            const result = await score();

            return Response.json({
                message: 'Scoring completed successfully',
                ...result,
            });
        } catch {
            return Response.json(
                { message: 'Scoring failed' },
                { status: 500 },
            );
        }
    };
