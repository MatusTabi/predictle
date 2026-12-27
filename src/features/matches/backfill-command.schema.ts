import { z } from 'zod';
import { backfillSourceSchema } from './backfill.schema';

export const backfillDocumentSchema = z
    .object({
        version: z.literal(1),
        database: z.string().min(1),
        createdAt: z.iso.datetime(),
        matches: z.array(
            z
                .object({
                    source: backfillSourceSchema,
                    startsAt: z
                        .number()
                        .int()
                        .min(-8640000000000000)
                        .max(8640000000000000),
                })
                .strict(),
        ),
    })
    .strict();
