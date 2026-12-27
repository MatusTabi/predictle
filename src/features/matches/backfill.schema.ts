import { z } from 'zod';

export const backfillSourceSchema = z
    .object({
        id: z.string().min(1),
        externalId: z.string().nullable(),
        homeTeam: z.string(),
        awayTeam: z.string(),
        homeScore: z.number().int().nonnegative().nullable(),
        awayScore: z.number().int().nonnegative().nullable(),
        date: z.string(),
        time: z.string(),
        tournamentId: z.string().nullable(),
        group: z.string().nullable(),
        starts_at: z.number().int().nullable(),
    })
    .strict()
    .refine((row) => (row.homeScore === null) === (row.awayScore === null));
