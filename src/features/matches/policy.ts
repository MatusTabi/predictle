import { dateSchema, localDateTimeSchema } from '@/shared/validation';
import { toBratislavaDateTime } from '@/shared/time';
import type { MatchResultState, MatchStartState } from './match.types';

export const resultDelayMs = 4 * 60 * 60 * 1000;

export const isValidMatchInstant = (value: number | null): value is number =>
    value !== null && Number.isSafeInteger(value) && Math.abs(value) <= 8.64e15;

/** Resolve only local times with exactly one round-tripping IANA-zone instant. */
export const bratislavaLocalToInstant = (input: string): number => {
    if (!localDateTimeSchema.safeParse(input).success) {
        throw new Error('Enter a valid Bratislava date and time.');
    }

    const [date, time] = input.split('T');

    const normalized = `${date}T${time.length === 5 ? `${time}:00` : time}`;

    const nominal = Date.parse(`${normalized}Z`);

    const offsets = new Set<number>();

    // Both sides of Bratislava's offset transitions, without machine-local parsing.
    for (let hours = -36; hours <= 36; hours += 12) {
        const sample = nominal + hours * 60 * 60 * 1000;

        if (!isValidMatchInstant(sample)) {
            continue;
        }

        const fields = toBratislavaDateTime(new Date(sample));

        offsets.add(Date.parse(`${fields.date}T${fields.time}Z`) - sample);
    }

    const candidates = new Set<number>();

    for (const offset of offsets) {
        const candidate = nominal - offset;

        if (!isValidMatchInstant(candidate)) {
            continue;
        }

        const fields = toBratislavaDateTime(new Date(candidate));

        if (`${fields.date}T${fields.time}` === normalized) {
            candidates.add(candidate);
        }
    }

    if (candidates.size !== 1) {
        throw new Error(
            'This Bratislava time is nonexistent or ambiguous. Choose another time.',
        );
    }

    return [...candidates][0];
};

export const getMatchDayRange = (input: string) => {
    const date = dateSchema.parse(input);

    const next = new Date(Date.parse(`${date}T00:00:00Z`) + 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

    return {
        from: bratislavaLocalToInstant(`${date}T00:00:00`),
        until: bratislavaLocalToInstant(`${next}T00:00:00`),
    };
};

export const getMatchStartState = (
    startsAt: number | null,
    now: Date,
): MatchStartState => {
    if (!isValidMatchInstant(startsAt) || !isValidMatchInstant(now.getTime())) {
        return 'invalid';
    }

    return now.getTime() >= startsAt ? 'started' : 'upcoming';
};

export const isResultEntryEligible = (
    match: MatchResultState,
    now: Date,
): boolean =>
    isValidMatchInstant(match.startsAt) &&
    isValidMatchInstant(now.getTime()) &&
    match.homeScore === null &&
    match.awayScore === null &&
    match.startsAt <= now.getTime() - resultDelayMs;
