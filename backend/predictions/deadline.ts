import { getMatchStartState } from '@/features/matches/policy';

/** Compatibility projection of the single canonical, fail-closed policy. */
export const hasPredictionDeadlinePassed = (
    startsAt: Date,
    now: Date,
): boolean => {
    return getMatchStartState(startsAt.getTime(), now) !== 'upcoming';
};
