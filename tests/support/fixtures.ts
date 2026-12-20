import {
    matches,
    predictions,
    tournament,
    tournamentParticipant,
    users,
} from '../../db/schema';
import type { DatabaseFixture } from './database.types';

export const seedFixture = async (db: DatabaseFixture['db']): Promise<void> => {
    await db.insert(users).values([
        { id: 'alice', name: 'Alice', email: 'alice@example.invalid' },
        { id: 'bob', name: 'Bob', email: 'bob@example.invalid' },
    ]);
    await db.insert(tournament).values({
        id: 'cup',
        name: 'Fixture Cup',
        slug: 'fixture-cup',
        category: 'football',
        startDate: '2026-07-15',
    });
    await db.insert(tournamentParticipant).values({
        id: 'participant',
        userId: 'alice',
        tournamentId: 'cup',
        correctWinners: 0,
        correctScores: 0,
        totalPredictions: 1,
        points: 0,
    });
    await db.insert(matches).values({
        id: 'match',
        externalId: 'fixture-match',
        homeTeam: 'Home',
        awayTeam: 'Away',
        homeScore: 2,
        awayScore: 1,
        date: '2026-07-15',
        time: '20:00:00',
        tournamentId: 'cup',
    });
    await db.insert(predictions).values({
        id: 'prediction',
        userId: 'alice',
        matchId: 'match',
        homeScore: 2,
        awayScore: 1,
        createdAt: '2026-07-15T17:00:00.000Z',
    });
};
