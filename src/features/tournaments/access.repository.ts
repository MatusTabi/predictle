import { and, eq, gt, sql } from 'drizzle-orm';
import type { Database } from '@/shared/server/database.types';
import type { ActiveInvitation, JoiningMode } from './tournament.types';
import { tournament } from './tournament.schema';
import { tournamentParticipant } from './participant.schema';
import { tournamentInvite } from './invitation.schema';

const participantPredicate = (
    userId: string,
    tournamentId: string,
) => sql`exists (
    select 1 from ${tournamentParticipant}
    where ${tournamentParticipant.userId} = ${userId}
    and ${tournamentParticipant.tournamentId} = ${tournamentId}
)`;

export const createTournamentAccessRepository = (db: Database) => ({
    getSettings: async (userId: string, tournamentId: string, now: number) => {
        const [row] = await db
            .select({
                tournamentId: tournament.id,
                joiningMode: tournament.joiningMode,
                token: tournamentInvite.token,
                expiresAt: tournamentInvite.expiresAt,
            })
            .from(tournament)
            .leftJoin(
                tournamentInvite,
                and(
                    eq(tournamentInvite.tournamentId, tournament.id),
                    eq(tournament.joiningMode, 'invite-only'),
                    gt(tournamentInvite.expiresAt, now),
                ),
            )
            .where(
                and(
                    eq(tournament.id, tournamentId),
                    participantPredicate(userId, tournamentId),
                ),
            );

        return row
            ? {
                  tournamentId: row.tournamentId,
                  joiningMode: row.joiningMode,
                  invitation:
                      row.token !== null && row.expiresAt !== null
                          ? { token: row.token, expiresAt: row.expiresAt }
                          : null,
              }
            : null;
    },

    updateSettings: async (
        userId: string,
        tournamentId: string,
        joiningMode: JoiningMode,
    ) => {
        const authorized = participantPredicate(userId, tournamentId);

        const [, rows] = await db.batch([
            db.delete(tournamentInvite).where(
                and(
                    eq(tournamentInvite.tournamentId, tournamentId),
                    authorized,
                    sql`exists (select 1 from ${tournament} where ${tournament.id} = ${tournamentId}
                    and ${tournament.joiningMode} <> ${joiningMode})`,
                ),
            ),
            db
                .update(tournament)
                .set({ joiningMode })
                .where(and(eq(tournament.id, tournamentId), authorized))
                .returning({ id: tournament.id }),
        ]);

        return rows.length > 0;
    },

    issueInvitation: async (
        userId: string,
        tournamentId: string,
        token: string,
        issuedAt: number,
        expiresAt: number,
    ) => {
        const rows = await db.all<ActiveInvitation>(sql`
            insert into ${tournamentInvite} (tournament_id, token, issued_at, expires_at)
            select ${tournament.id}, ${token}, ${issuedAt}, ${expiresAt} from ${tournament}
            where ${tournament.id} = ${tournamentId}
                and ${tournament.joiningMode} = 'invite-only'
                and ${participantPredicate(userId, tournamentId)}
            on conflict(tournament_id) do update set token = excluded.token,
                issued_at = excluded.issued_at, expires_at = excluded.expires_at
            returning token, expires_at as expiresAt
        `);

        return rows[0] ?? null;
    },

    revokeInvitation: async (userId: string, tournamentId: string) => {
        // A guarded no-op update establishes authorization even when no invite exists.
        const [rows] = await db.batch([
            db
                .update(tournament)
                .set({ id: tournamentId })
                .where(
                    and(
                        eq(tournament.id, tournamentId),
                        participantPredicate(userId, tournamentId),
                    ),
                )
                .returning({ id: tournament.id }),
            db
                .delete(tournamentInvite)
                .where(
                    and(
                        eq(tournamentInvite.tournamentId, tournamentId),
                        participantPredicate(userId, tournamentId),
                    ),
                ),
        ]);

        return rows.length > 0;
    },

    getInvitationTournament: async (token: string, now: number) => {
        const [row] = await db
            .select({ tournament })
            .from(tournamentInvite)
            .innerJoin(
                tournament,
                eq(tournamentInvite.tournamentId, tournament.id),
            )
            .where(
                and(
                    eq(tournamentInvite.token, token),
                    gt(tournamentInvite.expiresAt, now),
                    eq(tournament.joiningMode, 'invite-only'),
                ),
            );

        return row?.tournament ?? null;
    },

    admitParticipant: async (
        userId: string,
        tournamentId: string,
        now: number,
        token?: string,
    ) => {
        const policy =
            token === undefined
                ? sql`${tournament.joiningMode} = 'open'`
                : sql`${tournament.joiningMode} = 'invite-only' and exists (
                select 1 from ${tournamentInvite}
                where ${tournamentInvite.tournamentId} = ${tournament.id}
                    and ${tournamentInvite.token} = ${token}
                    and ${tournamentInvite.expiresAt} > ${now}
            )`;

        const rows = await db.all<{ id: string }>(sql`
            insert into ${tournamentParticipant} (id, "userId", "tournamentId")
            select ${crypto.randomUUID()}, ${userId}, ${tournament.id} from ${tournament}
            where ${tournament.id} = ${tournamentId} and (${policy})
            on conflict("userId", "tournamentId") do update set "userId" = excluded."userId"
            returning id
        `);

        return rows.length > 0;
    },
});
