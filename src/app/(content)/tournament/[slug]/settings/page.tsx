import { notFound } from 'next/navigation';
import {
    getTournamentBySlugV2,
    getTournamentSettingsV2,
} from '@/features/tournaments/server';
import { TournamentSettingsForm } from '@/features/tournaments/ui';
import type { TournamentDetailPageProps } from '../../tournament-pages.types';

export const dynamic = 'force-dynamic';

export default async function TournamentSettingsPage({
    params,
}: TournamentDetailPageProps) {
    const { slug } = await params;
    const tournament = await getTournamentBySlugV2(slug);

    if (!tournament) {
        notFound();
    }

    const result = await getTournamentSettingsV2(tournament.id);

    if (!result.ok) {
        if (result.code === 'PERSISTENCE_ERROR') {
            return (
                <p role="alert" className="p-8">
                    Unable to load joining settings. Please refresh and try
                    again.
                </p>
            );
        }

        notFound();
    }

    return (
        <TournamentSettingsForm
            key={`${result.data.joiningMode}:${result.data.invitation?.token ?? 'none'}`}
            tournament={tournament}
            settings={result.data}
        />
    );
}
