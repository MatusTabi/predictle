/** Compares instants only; interpreting legacy date/time strings is the caller's job. */
export const hasPredictionDeadlinePassed = (
    startsAt: Date,
    now: Date,
): boolean => {
    return startsAt.getTime() <= now.getTime();
};
