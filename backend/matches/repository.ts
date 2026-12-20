import 'server-only';

import { db, matches } from '@/db';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { MatchSchema } from './schema';
import { createMatchRepository } from './repository.factory';

export const matchRepository = createMatchRepository(db);

// Retained adapter persistence until SportsDB removal in Stage 6; sync is disabled.
export const create = async (match: MatchSchema | MatchSchema[]) => {
    const parsed = z.array(MatchSchema).or(MatchSchema).parse(match);
    const values = (Array.isArray(parsed) ? parsed : [parsed]).map((row) => ({
        externalId: row.idEvent,
        homeTeam: row.strHomeTeam,
        awayTeam: row.strAwayTeam,
        homeScore: row.intHomeScore ? parseInt(row.intHomeScore) : null,
        awayScore: row.intAwayScore ? parseInt(row.intAwayScore) : null,
        time: row.strTimeLocal,
        date: row.dateEventLocal,
    }));

    return db.transaction((tx) =>
        tx
            .insert(matches)
            .values(values)
            .onConflictDoUpdate({
                target: matches.externalId,
                set: { time: sql`excluded.time`, date: sql`excluded.date` },
            }),
    );
};
