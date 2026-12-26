import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { tournament } from './tournament.schema';

export const tournamentInvite = sqliteTable(
    'tournament_invite',
    {
        tournamentId: text('tournament_id')
            .primaryKey()
            .references(() => tournament.id, { onDelete: 'cascade' }),
        token: text('token').notNull().unique(),
        issuedAt: integer('issued_at').notNull(),
        expiresAt: integer('expires_at').notNull(),
    },
    (table) => [
        check(
            'tournament_invite_expiry_valid',
            sql`${table.expiresAt} > ${table.issuedAt}`,
        ),
    ],
);
