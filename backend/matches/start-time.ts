import { dateSchema, timeSchema } from '../access/validation';

const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bratislava',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
});

export const toBratislavaDateTime = (instant: Date) => {
    const parts = Object.fromEntries(
        formatter.formatToParts(instant).map((part) => [part.type, part.value]),
    );

    return {
        date: `${parts.year}-${parts.month}-${parts.day}`,
        time: `${parts.hour}:${parts.minute}:${parts.second}`,
    };
};

/** Interim wall-clock policy; DST disambiguation/UTC storage belongs to Stage 6. */
export const getMatchStartState = (
    date: string,
    time: string,
    now: Date,
): 'upcoming' | 'started' | 'invalid' => {
    if (
        !dateSchema.safeParse(date).success ||
        !timeSchema.safeParse(time).success ||
        !Number.isFinite(now.getTime())
    ) {
        return 'invalid';
    }

    const current = toBratislavaDateTime(now);
    const normalizedTime = time.length === 5 ? `${time}:00` : time;

    return `${date}T${normalizedTime}` <= `${current.date}T${current.time}`
        ? 'started'
        : 'upcoming';
};
