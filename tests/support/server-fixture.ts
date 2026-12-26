import {
    matches,
    predictions,
    tournament,
    tournamentParticipant,
    tournamentInvite,
    users,
} from '../../db/schema';
import { createTournamentFixture } from '@/features/tournaments/testing';
import { createMatchFixture } from '@/features/matches/testing';
import { createPredictionRepository } from '../../backend/predictions/repository.factory';
import { createLeaderboardRepository } from '../../backend/leaderboard/repository.factory';
import { createPredictionOperations } from '../../backend/predictions/operations';
import { createTestDatabase } from './database';
import { seedFixture } from './fixtures';
import { createClock } from './clock';

export const form = (values: Record<string, string | Blob>) => {
    const data = new FormData();

    for (const [key, value] of Object.entries(values)) {
        data.set(key, value);
    }

    return data;
};

export const createServerFixture = async () => {
    const fixture = await createTestDatabase();

    try {
        const { db } = fixture;

        await seedFixture(db);
        await db.update(matches).set({ homeScore: null, awayScore: null });
        await db.insert(users).values({
            id: 'outsider',
            name: 'Hidden Outsider',
            email: 'outsider@example.invalid',
        });
        await db.insert(tournament).values({
            id: 'other',
            name: 'Other Cup',
            slug: 'other-cup',
            category: 'football',
            startDate: '2026-07-15',
        });
        await db.insert(tournamentParticipant).values({
            id: 'bob-other',
            userId: 'bob',
            tournamentId: 'other',
            totalPredictions: 0,
        });
        await db.insert(matches).values([
            {
                id: 'other-match',
                externalId: 'other-match',
                tournamentId: 'other',
                homeTeam: 'Other Home',
                awayTeam: 'Other Away',
                date: '2026-07-15',
                time: '20:00:00',
                startsAt: Date.parse('2026-07-15T18:00:00Z'),
                homeScore: null,
                awayScore: null,
            },
            {
                id: 'orphan',
                externalId: 'orphan',
                tournamentId: null,
                homeTeam: 'Orphan Home',
                awayTeam: 'Orphan Away',
                date: '2026-07-15',
                time: '20:00:00',
                startsAt: Date.parse('2026-07-15T18:00:00Z'),
                homeScore: null,
                awayScore: null,
            },
        ]);
        await db.insert(predictions).values({
            id: 'outsider-prediction',
            userId: 'outsider',
            matchId: 'match',
            homeScore: 9,
            awayScore: 8,
        });

        const clock = createClock(new Date('2026-07-15T17:59:59.999Z'));
        let tokenSequence = 0;

        const generateToken = () =>
            (++tokenSequence).toString(16).padStart(64, '0');
        const predictionRepository = createPredictionRepository(db);
        const leaderboardRepository = createLeaderboardRepository(db);

        const asUser = (userId: string | null) => {
            const context = { getUserId: async () => userId, now: clock.now };
            const tournaments = createTournamentFixture({
                db,
                userId,
                now: clock.now,
                generateToken,
            });
            const matchOperations = createMatchFixture({
                ...context,
                db,
                requireParticipant: tournaments.requireParticipant,
                getTournamentBySlug: tournaments.getTournamentBySlug,
            });
            const predictionOperations = createPredictionOperations({
                repository: predictionRepository,
                getMatch: matchOperations.getPredictionMatch,
                requireParticipant: tournaments.requireParticipant,
                incrementCount:
                    leaderboardRepository.incrementParticipantTotalPredictions,
                now: clock.now,
            });

            return {
                tournaments,
                matches: matchOperations,
                predictions: predictionOperations,
            };
        };

        const snapshot = async () => ({
            invitations: await db
                .select()
                .from(tournamentInvite)
                .orderBy(tournamentInvite.tournamentId),
            matches: await db.select().from(matches).orderBy(matches.id),
            predictions: await db
                .select()
                .from(predictions)
                .orderBy(predictions.id),
            participants: await db
                .select()
                .from(tournamentParticipant)
                .orderBy(tournamentParticipant.id),
            tournaments: await db
                .select()
                .from(tournament)
                .orderBy(tournament.id),
        });

        return { ...fixture, clock, asUser, snapshot };
    } catch (error) {
        fixture.close();

        throw error;
    }
};
