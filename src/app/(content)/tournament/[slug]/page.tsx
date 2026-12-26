import { notFound } from 'next/navigation';
import {
    canAccessTournament,
    getTournamentBySlugV2,
    getTournamentParticipantsV2,
} from '@/features/tournaments/server';
import { TournamentDetailView } from '@/features/tournaments/ui';
import LeaderboardTable from '@/components/table/leaderboard/leaderboard';
import type { TournamentDetailPageProps } from '../tournament-pages.types';

const TournamentDetailPage = async ({ params }: TournamentDetailPageProps) => {
    const { slug } = await params;
    const tournament = await getTournamentBySlugV2(slug);

    if (!tournament) {
        notFound();
    }

    const canAccess = await canAccessTournament(tournament.id);
    const participants = canAccess
        ? await getTournamentParticipantsV2(tournament.id)
        : [];

    return (
        <TournamentDetailView
            tournament={tournament}
            canAccess={canAccess}
            leaderboard={
                canAccess ? (
                    <LeaderboardTable participants={participants} />
                ) : null
            }
        />
    );
};

export default TournamentDetailPage;
