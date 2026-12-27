import type { Match, MatchView, MatchWithUserPrediction } from './match.types';
import { getMatchStartState, isValidMatchInstant } from './policy';
import { toBratislavaDateTime } from '@/shared/time';

export const dbMatchToDtoList = (matches: Match[], now: Date): MatchView[] =>
    matches.map((match) => {
        const state = getMatchStartState(match.startsAt, now);

        const hasEnded = match.homeScore !== null && match.awayScore !== null;

        const local = isValidMatchInstant(match.startsAt)
            ? toBratislavaDateTime(new Date(match.startsAt))
            : { date: '', time: '' };

        return {
            id: match.id,
            externalId: match.externalId ?? match.id,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            startTime: local.time,
            date: local.date,
            startsAt: isValidMatchInstant(match.startsAt)
                ? new Date(match.startsAt).toISOString()
                : null,
            status: hasEnded
                ? 'closed'
                : state === 'invalid'
                  ? 'unavailable'
                  : state,
            hasStarted: state !== 'upcoming',
            isLive: state === 'started' && !hasEnded,
            hasEnded,
            predicted: false,
        };
    });

export const dbMatchWithPredictionToDtoList = (
    rows: MatchWithUserPrediction[],
    now: Date,
): MatchView[] =>
    rows.map(({ match, userPrediction }) => ({
        ...dbMatchToDtoList([match], now)[0],
        predicted: Boolean(userPrediction),
        userPrediction: userPrediction
            ? {
                  homeScore: userPrediction.homeScore,
                  awayScore: userPrediction.awayScore,
              }
            : undefined,
    }));
