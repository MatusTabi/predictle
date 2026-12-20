import type { Match } from '@/db/schema';
import type { MatchDTO } from './types';
import type { MatchWithUserPrediction } from './match.types';
import { getMatchStartState } from './start-time';

export const dbMatchToDtoList = (matches: Match[], now: Date): MatchDTO[] =>
    matches.map((match) => {
        const state = getMatchStartState(match.date, match.time, now);
        const hasEnded = match.homeScore !== null && match.awayScore !== null;

        return {
            id: match.id,
            externalId: match.externalId,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            startTime: match.time,
            date: match.date,
            hasStarted: state !== 'upcoming',
            isLive: state === 'started' && !hasEnded,
            hasEnded,
            predicted: false,
        };
    });

export const dbMatchWithPredictionToDtoList = (
    rows: MatchWithUserPrediction[],
    now: Date,
): MatchDTO[] =>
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
