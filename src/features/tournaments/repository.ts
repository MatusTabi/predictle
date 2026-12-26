import { and, count, desc, eq, inArray, not, or, sql } from 'drizzle-orm';
import { users } from '@/db/schema/auth';
import { tournament } from './tournament.schema';
import { tournamentParticipant } from './participant.schema';
import type { Database } from '@/shared/server/database.types';
import type { CreateTournamentInput } from './tournament.types';
import { createTournamentAccessRepository } from './access.repository';

export const createTournamentRepository = (db: Database) => ({
    ...createTournamentAccessRepository(db),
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
            return query.where(eq(tournament.joiningMode, 'open'));
        }

        return query.where(
            and(
                eq(tournament.joiningMode, 'open'),
                not(
                    inArray(
                        tournament.id,
                        db
                            .select({
                                tournamentId:
                                    tournamentParticipant.tournamentId,
                            })
                            .from(tournamentParticipant)
                            .where(eq(tournamentParticipant.userId, userId)),
                    ),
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

    getVisibleTournamentBySlug: async (slug: string, userId: string | null) => {
        const [row] = await db
            .select()
            .from(tournament)
            .where(
                and(
                    eq(tournament.slug, slug),
                    or(
                        eq(tournament.joiningMode, 'open'),
                        userId === null
                            ? sql`0`
                            : sql`exists (
                select 1 from ${tournamentParticipant} where ${tournamentParticipant.tournamentId} = ${tournament.id}
                and ${tournamentParticipant.userId} = ${userId}
            )`,
                    ),
                ),
            )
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

    createTournament: async (input: CreateTournamentInput, userId: string) => {
        const id = crypto.randomUUID();

        const [rows] = await db.batch([
            db
                .insert(tournament)
                .values({ ...input, id })
                .returning(),
            db
                .insert(tournamentParticipant)
                .values({ userId, tournamentId: id }),
        ]);

        return rows[0];
    },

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
