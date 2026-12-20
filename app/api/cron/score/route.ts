import { scoreFinishedTournamentMatches } from '@/backend/scoring/service';
import { createScoringCronHandler } from '@/backend/scoring/cron';

export const dynamic = 'force-dynamic';

export const GET = createScoringCronHandler({
    getSecret: () => process.env.CRON_SECRET,
    score: scoreFinishedTournamentMatches,
});
