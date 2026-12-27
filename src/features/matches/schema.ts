import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { tournament } from '@/features/tournaments/schema';

export type { Match } from './match.types';

export const matches = sqliteTable(
    'matches',
    {
        id: text('id')
            .primaryKey()
            .$defaultFn(() => crypto.randomUUID()),
        externalId: text('externalId').unique(),
        homeTeam: text('homeTeam').notNull(),
        awayTeam: text('awayTeam').notNull(),
        homeScore: integer('homeScore'),
        awayScore: integer('awayScore'),
        // Preserved source/compatibility fields, never deadline or filtering authority.
        date: text('date').notNull(),
        time: text('time').notNull(),
        tournamentId: text('tournamentId').references(() => tournament.id, {
            onDelete: 'set null',
        }),
        strGroup: text('group'),
        startsAt: integer('starts_at'),
    },
    (table) => [
        check(
            'matches_start_valid',
            sql`${table.startsAt} IS NULL OR (typeof(${table.startsAt}) = 'integer' AND ${table.startsAt} BETWEEN -8640000000000000 AND 8640000000000000)`,
        ),
        check(
            'matches_result_valid',
            sql`(${table.homeScore} IS NULL AND ${table.awayScore} IS NULL) OR (typeof(${table.homeScore}) = 'integer' AND typeof(${table.awayScore}) = 'integer' AND ${table.homeScore} >= 0 AND ${table.awayScore} >= 0)`,
        ),
    ],
);
