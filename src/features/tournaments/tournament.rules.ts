import { z } from 'zod';
import {
    dateSchema,
    identifierSchema,
    identifierMaxLength,
    localDateTimeSchema,
} from '@/shared/validation';
import { toBratislavaDateTime } from '@/shared/time';

export const tournamentInputSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, 'Enter a tournament name.')
        .max(identifierMaxLength),
    category: z.string().trim().min(1, 'Enter a category.').max(100),
    startDate: localDateTimeSchema,
});

export const tournamentIdentifierSchema = identifierSchema;

export const tournamentSlug = (name: string) =>
    name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, identifierMaxLength)
        .replace(/-+$/g, '') || 'tournament';

export const suffixedTournamentSlug = (base: string, suffix: number) => {
    const ending = `-${suffix}`;

    return `${base.slice(0, identifierMaxLength - ending.length).replace(/-+$/g, '')}${ending}`;
};

const instantSchema = z.iso.datetime({ offset: true });

const localStart = (value: string) => {
    if (dateSchema.safeParse(value).success) {
        return `${value}T00:00:00`;
    }

    if (localDateTimeSchema.safeParse(value).success) {
        return value.length === 16 ? `${value}:00` : value;
    }

    return null;
};

export const getTournamentStartStatus = (
    value: string,
    now: Date,
): 'upcoming' | 'started' | 'invalid' => {
    if (!Number.isFinite(now.getTime())) {
        return 'invalid';
    }

    if (instantSchema.safeParse(value).success) {
        return Date.parse(value) <= now.getTime() ? 'started' : 'upcoming';
    }

    const local = localStart(value);

    if (!local) {
        return 'invalid';
    }

    const current = toBratislavaDateTime(now);

    return local <= `${current.date}T${current.time}` ? 'started' : 'upcoming';
};

export const formatTournamentStart = (value: string): string => {
    const instant = instantSchema.safeParse(value).success;

    const local = instant ? null : localStart(value);

    if (!instant && !local) {
        return 'Start date unavailable';
    }

    // UTC here formats validated local fields unchanged; it does not resolve a
    // naive Bratislava value to an instant or choose a DST fold/gap policy.
    const date = new Date(instant ? value : `${local}Z`);

    const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: instant ? 'Europe/Bratislava' : 'UTC',
        dateStyle: 'medium',
        timeStyle: 'short',
        hourCycle: 'h23',
    }).format(date);

    return `${formatted} (Europe/Bratislava)`;
};
