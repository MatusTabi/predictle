import { dateSchema, timeSchema } from '../access/validation';

import { toBratislavaDateTime } from '@/shared/time';

export { toBratislavaDateTime } from '@/shared/time';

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
