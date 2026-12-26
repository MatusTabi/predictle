import {
    matches,
    predictions,
    tournamentParticipant,
    users,
} from '../../db/schema';
import type { DatabaseFixture } from './database.types';
import { sql } from 'drizzle-orm';

export const seedFixture = async (
    db: DatabaseFixture['db'],
    legacy = false,
): Promise<void> => {
    await db.insert(users).values([
        { id: 'alice', name: 'Alice', email: 'alice@example.invalid' },
        { id: 'bob', name: 'Bob', email: 'bob@example.invalid' },
    ]);
    // Explicit legacy columns let the same synthetic records seed pre-0002 upgrades.
    await db.run(sql`INSERT INTO tournament (id, name, slug, category, start_date)
        VALUES ('cup', 'Fixture Cup', 'fixture-cup', 'football', '2026-07-15')`);
    await db.insert(tournamentParticipant).values({
        id: 'participant',
        userId: 'alice',
        tournamentId: 'cup',
        correctWinners: 0,
        correctScores: 0,
        totalPredictions: 1,
        points: 0,
    });
    await db.run(sql`INSERT INTO matches (id, externalId, homeTeam, awayTeam, homeScore, awayScore, date, time, tournamentId)
        VALUES ('match', 'fixture-match', 'Home', 'Away', 2, 1, '2026-07-15', '20:00:00', 'cup')`);

    if (!legacy) {
        await db
            .update(matches)
            .set({ startsAt: Date.parse('2026-07-15T18:00:00Z') });
    }
    await db.insert(predictions).values({
        id: 'prediction',
        userId: 'alice',
        matchId: 'match',
        homeScore: 2,
        awayScore: 1,
        createdAt: '2026-07-15T17:00:00.000Z',
    });
};
