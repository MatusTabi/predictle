import { and, count, desc, eq, inArray, not } from 'drizzle-orm';
import { users } from '@/db/schema/auth';
import { tournament } from './tournament.schema';
import { tournamentParticipant } from './participant.schema';
import type { Database } from '@/shared/server/database.types';
import type { CreateTournamentInput } from './tournament.types';

export const createTournamentRepository = (db: Database) => ({
    getActiveTournaments: (userId: string) =>
        db
            .select()
            .from(tournament)
            .innerJoin(
                tournamentParticipant,
                eq(tournament.id, tournamentParticipant.tournamentId),
            )
            .where(eq(tournamentParticipant.userId, userId)),

    getAvailableTournaments: (userId: string | null) => {
        const query = db.select().from(tournament);

        if (!userId) {
            return query;
        }

        return query.where(
            not(
                inArray(
                    tournament.id,
                    db
                        .select({
                            tournamentId: tournamentParticipant.tournamentId,
                        })
                        .from(tournamentParticipant)
                        .where(eq(tournamentParticipant.userId, userId)),
                ),
            ),
        );
    },

    getTournamentBySlug: async (slug: string) => {
        const [row] = await db
            .select()
            .from(tournament)
            .where(eq(tournament.slug, slug))
            .limit(1);

        return row;
    },

    getTournamentById: async (id: string) => {
        const [row] = await db
            .select()
            .from(tournament)
            .where(eq(tournament.id, id))
            .limit(1);

        return row;
    },

    isParticipant: async (userId: string, tournamentId: string) => {
        const [row] = await db
            .select({ id: tournamentParticipant.id })
            .from(tournamentParticipant)
            .where(
                and(
                    eq(tournamentParticipant.userId, userId),
                    eq(tournamentParticipant.tournamentId, tournamentId),
                ),
            )
            .limit(1);

        return row !== undefined;
    },

    getTournamentParticipantCounts: async (
        ids: string[],
    ): Promise<Record<string, number>> => {
        if (ids.length === 0) {
            return {};
        }

        const rows = await db
            .select({
                tournamentId: tournamentParticipant.tournamentId,
                players: count(tournamentParticipant.id),
            })
            .from(tournamentParticipant)
            .where(inArray(tournamentParticipant.tournamentId, ids))
            .groupBy(tournamentParticipant.tournamentId);

        return Object.fromEntries(
            rows.map((row) => [row.tournamentId, row.players]),
        );
    },

    createTournament: async (input: CreateTournamentInput) => {
        const [row] = await db.insert(tournament).values(input).returning();

        return row;
    },

    ensureTournamentParticipation: (userId: string, tournamentId: string) =>
        db
            .insert(tournamentParticipant)
            .values({ userId, tournamentId })
            .onConflictDoNothing(),

    getTournamentParticipants: async (tournamentId: string) => {
        const rows = await db
            .select({
                id: tournamentParticipant.id,
                userId: tournamentParticipant.userId,
                correctWinners: tournamentParticipant.correctWinners,
                correctScores: tournamentParticipant.correctScores,
                totalPredictions: tournamentParticipant.totalPredictions,
                points: tournamentParticipant.points,
                userName: users.name,
            })
            .from(tournamentParticipant)
            .innerJoin(users, eq(tournamentParticipant.userId, users.id))
            .where(eq(tournamentParticipant.tournamentId, tournamentId))
            .orderBy(desc(tournamentParticipant.points));

        return rows.map((row, index) => ({
            ...row,
            rank: index + 1,
            userName: row.userName || 'Unknown',
        }));
    },
});
