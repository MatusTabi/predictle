import type {
    Tournament,
    TournamentDetail,
    TournamentSummary,
} from './tournament.types';
import { getTournamentStartStatus } from './tournament.rules';

export const tournamentSummary = (
    row: Tournament,
    players: number,
    now: Date,
): TournamentSummary => {
    const startStatus = getTournamentStartStatus(row.startDate, now);

    return {
        id: row.id,
        slug: row.slug,
        title: row.name,
        category: row.category,
        isLive: startStatus === 'started',
        startStatus,
        players,
        joiningMode: row.joiningMode,
    };
};

export const tournamentDetail = (
    row: Tournament,
    players: number,
    now: Date,
): TournamentDetail => ({
    ...tournamentSummary(row, players, now),
    startDate: row.startDate,
});
