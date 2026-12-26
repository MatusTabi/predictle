import 'server-only';

import { getMatchFeature } from './runtime';
import type { MatchView } from './match.types';
import type { MatchV2, MatchDayV2 } from './contracts/v2';
import type { MatchDTO, TournamentMatchesByDayDTO } from './contracts/v1.types';

const matchV1 = (match: MatchView): MatchDTO => ({
    id: match.id,
    externalId: match.externalId,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    startTime: match.startTime,
    date: match.date,
    hasEnded: match.hasEnded,
    hasStarted: match.hasStarted,
    isLive: match.isLive,
    predicted: match.predicted,
    ...(match.userPrediction ? { userPrediction: match.userPrediction } : {}),
});

const matchV2 = (match: MatchView): MatchV2 => ({
    id: match.id,
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    homeScore: match.homeScore,
    awayScore: match.awayScore,
    startsAt: match.startsAt,
    startTime: match.startTime,
    date: match.date,
    status: match.status,
    hasEnded: match.hasEnded,
    hasStarted: match.hasStarted,
    isLive: match.isLive,
    predicted: match.predicted,
    ...(match.userPrediction ? { userPrediction: match.userPrediction } : {}),
});

export const getAllMatchesV2 = async () =>
    (await getMatchFeature().operations.getAllMatches()).map(matchV2);

export const getTournamentMatchesByDateV2 = async (
    id: string,
    date: string,
) => {
    const { operations } = getMatchFeature();

    await operations.requireCanonicalTournamentStarts(id);

    return (await operations.getTournamentMatchesByDate(id, date)).map(matchV2);
};

export const getReadyTournamentMatchesV2 = async (id: string) => {
    const { operations } = getMatchFeature();

    await operations.requireCanonicalTournamentStarts(id);

    return (await operations.getRecentUnendedTournamentMatches(id)).map(
        matchV2,
    );
};

export const getTournamentMatchesWithPredictionsV2 = async (
    id: string,
    date: string,
): Promise<MatchDayV2[]> => {
    const { operations } = getMatchFeature();

    await operations.requireCanonicalTournamentStarts(id);

    return (await operations.getTournamentMatchesWithPredictions(id, date)).map(
        (day) => ({
            date: day.date,
            matches: day.matches.map((match) => ({
                id: match.id,
                homeTeam: match.homeTeam,
                awayTeam: match.awayTeam,
                homeScore: match.homeScore,
                awayScore: match.awayScore,
                startsAt: match.startsAt,
                startTime: match.startTime,
                date: match.date,
                status: match.status,
                hasEnded: match.hasEnded,
                predictionsVisible: match.predictionsVisible,
                predictions: match.predictions,
            })),
        }),
    );
};

export const getPredictionMatch = async (id: string) =>
    getMatchFeature().operations.getPredictionMatch(id);

// V1 serialization remains available only for legacy prediction action responses.
export const getMatchByIdV1 = async (id: string) => {
    const match = await getMatchFeature().operations.getMatchById(id);

    return match ? matchV1(match) : null;
};

export const getAllMatchesV1 = async () =>
    (await getMatchFeature().operations.getAllMatches()).map(matchV1);

export const getMatchesByDateV1 = async (date: string) =>
    (await getMatchFeature().operations.getMatchesByDate(date)).map(matchV1);

export const getMatchesForPredictionDayV1 = async (id: string, date: string) =>
    (
        await getMatchFeature().operations.getTournamentMatchesByDate(id, date)
    ).map(matchV1);

export const getTournamentMatchesWithPredictionsV1 = async (
    id: string,
    date: string,
): Promise<TournamentMatchesByDayDTO[]> =>
    (
        await getMatchFeature().operations.getTournamentMatchesWithPredictions(
            id,
            date,
        )
    ).map((day) => ({
        date: day.date,
        matches: day.matches.map((match) => ({
            id: match.id,
            externalId: match.externalId,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            homeScore: match.homeScore,
            awayScore: match.awayScore,
            startTime: match.startTime,
            date: match.date,
            hasEnded: match.hasEnded,
            predictionsVisible: match.predictionsVisible,
            predictions: match.predictions,
        })),
    }));

export const getReadyTournamentMatchesV1 = async (id: string) =>
    (
        await getMatchFeature().operations.getRecentUnendedTournamentMatches(id)
    ).map(matchV1);

export const addMatchLegacyV1 = async (slug: string, input: unknown) =>
    getMatchFeature().operations.addTournamentMatch(slug, input);

export const endMatchLegacyV1 = async (slug: string, input: unknown) =>
    getMatchFeature().operations.endTournamentMatch(slug, input);

export type { PredictionMatch } from './match.types';
