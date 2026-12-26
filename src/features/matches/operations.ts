import {
    dateSchema,
    formDataSchema,
    identifierSchema,
    parseInput,
    withSafePersistenceErrors,
} from '@/shared/validation';
import { dbMatchToDtoList, dbMatchWithPredictionToDtoList } from './mapper';
import {
    bratislavaLocalToInstant,
    getMatchDayRange,
    getMatchStartState,
    isResultEntryEligible,
    isValidMatchInstant,
    resultDelayMs,
} from './policy';
import { toBratislavaDateTime } from '@/shared/time';
import type { MatchDependencies } from './match.types';
import type { PredictionBoardMatch } from './match.types';
import { addMatchInputSchema, matchResultInputSchema } from './validation';

export const createMatchOperations = ({
    repository,
    getUserId,
    requireParticipant,
    getTournamentBySlug,
    now,
}: MatchDependencies) => {
    const getAllMatches = async () => {
        const userId = await getUserId();

        if (!userId) {
            return [];
        }

        const snapshot = now();

        return dbMatchWithPredictionToDtoList(
            await repository.getAllWithUserPrediction(userId),
            snapshot,
        );
    };

    const resolveTournament = async (input: string) => {
        const slug = parseInput(identifierSchema, input);

        const tournament = await getTournamentBySlug(slug);

        if (!tournament) {
            throw new Error('Tournament not found.');
        }

        await requireParticipant(tournament.id);

        return tournament;
    };

    return {
        getAllMatches,

        requireCanonicalTournamentStarts: async (input: string) => {
            const tournamentId = parseInput(identifierSchema, input);

            await requireParticipant(tournamentId);

            if (await repository.getUnbackfilledByTournament(tournamentId)) {
                throw new Error(
                    'Match start times are unavailable. Complete the approved backfill before viewing this schedule.',
                );
            }
        },

        getPredictionMatch: async (input: string) => {
            const matchId = parseInput(identifierSchema, input);

            const match = await repository.getById(matchId);

            if (!match?.tournamentId) {
                return null;
            }

            await requireParticipant(match.tournamentId);

            return {
                id: match.id,
                tournamentId: match.tournamentId,
                startsAt: match.startsAt,
                homeScore: match.homeScore,
                awayScore: match.awayScore,
            };
        },

        getMatchesByDate: async (input: string) => {
            const date = parseInput(dateSchema, input);

            return (await getAllMatches()).filter(
                (match) => match.date === date,
            );
        },

        getMatchById: async (input: string) => {
            const matchId = parseInput(identifierSchema, input);

            const match = await repository.getById(matchId);

            if (!match?.tournamentId) {
                return null;
            }

            const userId = await requireParticipant(match.tournamentId);

            const row = await repository.getByIdWithUserPrediction(
                userId,
                matchId,
            );

            return row ? dbMatchWithPredictionToDtoList([row], now())[0] : null;
        },

        getTournamentMatchesByDate: async (
            input: string,
            dateInput: string,
        ) => {
            const tournamentId = parseInput(identifierSchema, input);

            const date = parseInput(dateSchema, dateInput);

            const userId = await requireParticipant(tournamentId);

            const rows = await repository.getAllWithUserPrediction(userId);

            const range = getMatchDayRange(date);

            return dbMatchWithPredictionToDtoList(
                rows.filter(
                    ({ match }) =>
                        match.tournamentId === tournamentId &&
                        isValidMatchInstant(match.startsAt) &&
                        match.startsAt >= range.from &&
                        match.startsAt < range.until,
                ),
                now(),
            );
        },

        getTournamentMatchesWithPredictions: async (
            input: string,
            dateInput: string,
        ) => {
            const tournamentId = parseInput(identifierSchema, input);

            const date = parseInput(dateSchema, dateInput);

            const userId = await requireParticipant(tournamentId);

            const snapshot = now();

            const range = getMatchDayRange(date);

            const rows = await repository.getByTournamentWithPredictions(
                tournamentId,
                range.from,
                range.until,
            );

            const byId = new Map<string, PredictionBoardMatch>();

            for (const { match, prediction, user } of rows) {
                const visible =
                    getMatchStartState(match.startsAt, snapshot) === 'started';

                const view = dbMatchToDtoList([match], snapshot)[0];

                const dto: PredictionBoardMatch =
                    byId.get(match.id) ??
                    ({
                        id: match.id,
                        externalId: view.externalId,
                        homeTeam: match.homeTeam,
                        awayTeam: match.awayTeam,
                        homeScore: match.homeScore,
                        awayScore: match.awayScore,
                        startTime: view.startTime,
                        date: view.date,
                        startsAt: view.startsAt,
                        status: view.status,
                        hasEnded:
                            match.homeScore !== null &&
                            match.awayScore !== null,
                        predictionsVisible: visible,
                        predictions: [],
                    } satisfies PredictionBoardMatch);

                if (prediction && user && (visible || user.id === userId)) {
                    dto.predictions.push({
                        userId: user.id,
                        userName: user.name || 'Unknown',
                        homeScore: prediction.homeScore,
                        awayScore: prediction.awayScore,
                    });
                }

                byId.set(match.id, dto);
            }

            return byId.size
                ? [{ date, matches: Array.from(byId.values()) }]
                : [];
        },

        getRecentUnendedTournamentMatches: async (input: string) => {
            const tournamentId = parseInput(identifierSchema, input);

            await requireParticipant(tournamentId);

            const snapshot = now();

            if (!isValidMatchInstant(snapshot.getTime())) {
                return [];
            }

            const rows = await repository.getUnendedByTournamentBefore(
                tournamentId,
                snapshot.getTime() - resultDelayMs,
            );

            return dbMatchToDtoList(rows, snapshot);
        },

        addTournamentMatch: async (slug: string, payload: unknown) => {
            const tournament = await resolveTournament(slug);

            const formData = parseInput(formDataSchema, payload);

            const input = parseInput(addMatchInputSchema, {
                homeTeam: formData.get('homeTeam'),
                awayTeam: formData.get('awayTeam'),
                startsAt: formData.get('startsAt'),
            });

            const startsAt = bratislavaLocalToInstant(input.startsAt);

            const { date, time } = toBratislavaDateTime(new Date(startsAt));

            await withSafePersistenceErrors(() =>
                repository.createTournamentMatch({
                    tournamentId: tournament.id,
                    homeTeam: input.homeTeam,
                    awayTeam: input.awayTeam,
                    startsAt,
                    date,
                    time,
                }),
            );

            return tournament;
        },

        endTournamentMatch: async (slug: string, payload: unknown) => {
            const tournament = await resolveTournament(slug);

            const formData = parseInput(formDataSchema, payload);

            const input = parseInput(matchResultInputSchema, {
                matchId: formData.get('matchId'),
                homeScore: formData.get('homeScore'),
                awayScore: formData.get('awayScore'),
            });

            const userId = await requireParticipant(tournament.id);

            const existing = await repository.getById(input.matchId);

            if (!existing || existing.tournamentId !== tournament.id) {
                throw new Error('Match not found in this tournament.');
            }

            const snapshot = now();

            if (!isResultEntryEligible(existing, snapshot)) {
                throw new Error(
                    'Match is already closed or is not ready for a final result.',
                );
            }

            const match = await withSafePersistenceErrors(() =>
                repository.setTournamentMatchScore({
                    ...input,
                    tournamentId: tournament.id,
                    userId,
                    cutoff: snapshot.getTime() - resultDelayMs,
                }),
            );

            if (!match) {
                throw new Error(
                    'Match is already closed or is not ready for a final result.',
                );
            }

            return tournament;
        },
    };
};
