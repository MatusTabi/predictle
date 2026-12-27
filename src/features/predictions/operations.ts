import { z } from 'zod';
import { identifierSchema, scoreSchema } from '@/shared/validation';
import { getMatchStartState } from '@/features/matches/policy';
import type { MatchV2 } from '@/features/matches/contracts/v2';
import {
    predictionDayV2Schema,
    submitPredictionV2Schema,
} from './contracts/v2';
import type { PredictionDependencies } from './prediction.types';
import { PredictionError } from './errors';

const legacyInputSchema = z.object({
    matchId: identifierSchema,
    homeScore: scoreSchema,
    awayScore: scoreSchema,
});

export const createPredictionOperations = (
    dependencies: PredictionDependencies,
) => {
    const {
        repository,
        getUserId,
        requireParticipant,
        getMatch,
        getMatches,
        now,
    } = dependencies;

    const participant = async (tournamentId: string) => {
        const viewerId = await getUserId();

        if (!viewerId) {
            throw new PredictionError('unauthenticated');
        }

        try {
            if ((await requireParticipant(tournamentId)) !== viewerId) {
                throw new PredictionError('forbidden');
            }
        } catch {
            throw new PredictionError('forbidden');
        }

        return viewerId;
    };

    const submitPredictionV2 = async (payload: unknown) => {
        const parsed = submitPredictionV2Schema.safeParse(payload);

        if (!parsed.success) {
            throw new PredictionError('validation');
        }

        const input = parsed.data;

        const viewerId = await participant(input.tournamentId);

        const match = await getMatch(input.matchId);

        if (!match || match.tournamentId !== input.tournamentId) {
            throw new PredictionError('forbidden');
        }

        // Take time after asynchronous access/match reads, not at action entry.
        const snapshot = now();

        const state = getMatchStartState(match.startsAt, snapshot);

        if (state === 'invalid') {
            throw new PredictionError('unavailable');
        }

        if (
            state === 'started' ||
            match.homeScore !== null ||
            match.awayScore !== null
        ) {
            throw new PredictionError('locked');
        }

        let saved: Awaited<ReturnType<typeof repository.save>>;

        try {
            saved = await repository.save({
                ...input,
                userId: viewerId,
                now: snapshot.getTime(),
            });
        } catch {
            throw new PredictionError('unknown');
        }

        if (!saved) {
            throw new PredictionError('locked');
        }

        return { ...input, viewerId };
    };

    return {
        submitPredictionV2,

        submitPrediction: async (payload: unknown) => {
            const parsed = legacyInputSchema.safeParse(payload);

            if (!parsed.success) {
                throw new PredictionError('validation');
            }

            if (!(await getUserId())) {
                throw new PredictionError('unauthenticated');
            }

            const match = await getMatch(parsed.data.matchId);

            if (!match?.tournamentId) {
                throw new PredictionError('forbidden');
            }

            await submitPredictionV2({
                ...parsed.data,
                tournamentId: match.tournamentId,
            });

            return parsed.data.matchId;
        },

        getDayV2: async (payload: unknown) => {
            const parsed = predictionDayV2Schema.safeParse(payload);

            if (!parsed.success) {
                throw new PredictionError('validation');
            }

            const { tournamentId, date } = parsed.data;

            const viewerId = await participant(tournamentId);

            // The public v2 match read checks canonical coverage and serializes only own scores.
            let dayMatches: MatchV2[];

            try {
                dayMatches = await getMatches(tournamentId, date);
            } catch {
                throw new PredictionError('unavailable');
            }

            return { viewerId, tournamentId, date, matches: dayMatches };
        },
    };
};
