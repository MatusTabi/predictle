import { z } from 'zod';
import {
    dateSchema,
    formDataSchema,
    formScoreSchema,
    identifierSchema,
    localDateTimeSchema,
    parseInput,
    withSafePersistenceErrors,
} from '../access/validation';
import { dbMatchToDtoList, dbMatchWithPredictionToDtoList } from './mapper';
import { getMatchStartState, toBratislavaDateTime } from './start-time';
import type { MatchDependencies } from './match.types';
import type {
    TournamentMatchesByDayDTO,
    TournamentMatchWithPredictionsDTO,
} from './types';

const addSchema = z.object({
    homeTeam: z.string().trim().min(1).max(100),
    awayTeam: z.string().trim().min(1).max(100),
    startsAt: localDateTimeSchema,
});

const resultSchema = z.object({
    matchId: identifierSchema,
    homeScore: formScoreSchema,
    awayScore: formScoreSchema,
});

export const disabledSportsDbSync = async () => {
    throw new Error(
        'SportsDB synchronization is disabled. Manage matches manually.',
    );
};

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

            return dbMatchWithPredictionToDtoList(
                rows.filter(
                    ({ match }) =>
                        match.tournamentId === tournamentId &&
                        match.date === date,
                ),
                now(),
            );
        },

        getTournamentMatchesWithPredictions: async (
            input: string,
            dateInput: string,
        ): Promise<TournamentMatchesByDayDTO[]> => {
            const tournamentId = parseInput(identifierSchema, input);
            const date = parseInput(dateSchema, dateInput);
            const userId = await requireParticipant(tournamentId);
            const snapshot = now();
            const rows = await repository.getByTournamentWithPredictions(
                tournamentId,
                date,
            );
            const byId = new Map<string, TournamentMatchWithPredictionsDTO>();

            for (const { match, prediction, user } of rows) {
                const visible =
                    getMatchStartState(match.date, match.time, snapshot) ===
                    'started';
                const dto: TournamentMatchWithPredictionsDTO =
                    byId.get(match.id) ??
                    ({
                        id: match.id,
                        externalId: match.externalId,
                        homeTeam: match.homeTeam,
                        awayTeam: match.awayTeam,
                        homeScore: match.homeScore,
                        awayScore: match.awayScore,
                        startTime: match.time,
                        date: match.date,
                        hasEnded:
                            match.homeScore !== null &&
                            match.awayScore !== null,
                        predictionsVisible: visible,
                        predictions: [],
                    } satisfies TournamentMatchWithPredictionsDTO);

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
            const cutoff = toBratislavaDateTime(
                new Date(snapshot.getTime() - 4 * 60 * 60 * 1000),
            );
            const rows = await repository.getUnendedByTournamentBefore(
                tournamentId,
                cutoff.date,
                cutoff.time,
            );

            return dbMatchToDtoList(rows, snapshot);
        },

        addTournamentMatch: async (slug: string, payload: unknown) => {
            const tournament = await resolveTournament(slug);
            const formData = parseInput(formDataSchema, payload);
            const input = parseInput(addSchema, {
                homeTeam: formData.get('homeTeam'),
                awayTeam: formData.get('awayTeam'),
                startsAt: formData.get('startsAt'),
            });
            const [date, time] = input.startsAt.split('T');

            await withSafePersistenceErrors(() =>
                repository.createTournamentMatch({
                    tournamentId: tournament.id,
                    homeTeam: input.homeTeam,
                    awayTeam: input.awayTeam,
                    date,
                    time: time.length === 5 ? `${time}:00` : time,
                }),
            );

            return tournament;
        },

        endTournamentMatch: async (slug: string, payload: unknown) => {
            const tournament = await resolveTournament(slug);
            const formData = parseInput(formDataSchema, payload);
            const input = parseInput(resultSchema, {
                matchId: formData.get('matchId'),
                homeScore: formData.get('homeScore'),
                awayScore: formData.get('awayScore'),
            });
            const match = await withSafePersistenceErrors(() =>
                repository.setTournamentMatchScore({
                    ...input,
                    tournamentId: tournament.id,
                }),
            );

            if (!match) {
                throw new Error('Match not found in this tournament.');
            }

            return tournament;
        },
    };
};
