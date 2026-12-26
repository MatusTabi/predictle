import type { Config } from 'drizzle-kit';

export default {
    schema: './db/schema',
    out: './drizzle',
    dialect: 'turso',
} satisfies Config;
