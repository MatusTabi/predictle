import type { z } from 'zod';
import type { backfillSourceSchema } from './backfill.schema';

export type MatchBackfillSource = z.infer<typeof backfillSourceSchema>;

export type MatchStartBackfillPlan = ReadonlyArray<{
    source: Readonly<MatchBackfillSource>;
    startsAt: number;
}>;
