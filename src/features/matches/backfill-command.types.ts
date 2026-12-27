import type { z } from 'zod';
import type { backfillDocumentSchema } from './backfill-command.schema';

export type BackfillDocument = z.infer<typeof backfillDocumentSchema>;

export type BackfillCommandEnvironment = Readonly<{
    BACKFILL_DATABASE_AUTH_TOKEN?: string;
}>;
