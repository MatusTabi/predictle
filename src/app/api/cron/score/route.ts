import { scoreFinishedTournamentMatches } from '@/backend/scoring/service';
import { createScoringCronHandler } from '@/backend/scoring/cron';
import { getCronSecret } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

export const GET = createScoringCronHandler({
    getSecret: getCronSecret,
    score: scoreFinishedTournamentMatches,
});
