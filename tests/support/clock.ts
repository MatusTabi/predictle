/** An explicit clock for tests: no sleeping or global Date replacement. */
export const createClock = (initial: Date) => {
    let instant = initial.getTime();

    return {
        now: () => new Date(instant),
        advance: (milliseconds: number) => {
            instant += milliseconds;
        },
    };
};
