import { sql } from 'drizzle-orm';
import { check, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const tournament = sqliteTable(
    'tournament',
    {
        id: text('id')
            .primaryKey()
            .$defaultFn(() => crypto.randomUUID()),

        name: text('name').notNull(),
        slug: text('slug').notNull().unique(),
        category: text('category').notNull(),
        startDate: text('start_date').notNull(),
        joiningMode: text('joining_mode', { enum: ['open', 'invite-only'] })
            .notNull()
            .default('open'),
    },
    (table) => [
        check(
            'tournament_joining_mode_valid',
            sql`${table.joiningMode} in ('open', 'invite-only')`,
        ),
    ],
);
