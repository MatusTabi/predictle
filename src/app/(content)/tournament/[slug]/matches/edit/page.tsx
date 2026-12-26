import { getRecentUnendedTournamentMatches } from '@/backend/matches/service';
import {
    canAccessTournament,
    getTournamentBySlugV2 as getTournamentBySlug,
} from '@/features/tournaments/server';
import {
    AddMatchForm,
    MatchResultForm,
} from '@/components/tournament/match-management-forms';
import { notFound } from 'next/navigation';
import { TournamentAccessNotice } from '@/features/tournaments/ui';

import type { TournamentDetailPageProps } from '../../../tournament-pages.types';

const CreateTournamentMatchPage = async ({
    params,
}: TournamentDetailPageProps) => {
    const { slug } = await params;
    const tournament = await getTournamentBySlug(slug);

    if (!tournament) {
        notFound();
    }

    if (!(await canAccessTournament(tournament.id))) {
        return (
            <main className="p-8">
                <h1 className="mb-6 text-3xl font-bold">{tournament.title}</h1>
                <TournamentAccessNotice tournament={tournament} />
            </main>
        );
    }

    const recentMatches = await getRecentUnendedTournamentMatches(
        tournament.id,
    );

    return (
        <main className="flex flex-col flex-1 min-w-0 gap-4 p-4 sm:gap-6 sm:p-6 lg:p-8">
            <section className="border border-inverse-on-surface rounded-lg bg-primary-container p-5 sm:p-8">
                <h1 className="text-3xl font-bold text-on-surface sm:text-5xl">
                    Edit Matches
                </h1>
                <p className="mt-4 text-on-surface/70">
                    Add matches and enter final scores for the tournament.
                    Changes will reflect on the tournament prediction page for
                    users to submit their predictions.
                </p>
            </section>

            <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-6">
                <AddMatchForm tournamentSlug={tournament.slug} />
                <section className="flex w-full flex-col rounded-lg border border-inverse-on-surface p-5 text-on-surface/70 sm:p-8 lg:h-130 lg:w-1/2 lg:overflow-hidden">
                    <h2 className="mb-4 text-2xl font-bold text-on-surface">
                        Manage recent matches
                    </h2>
                    <p className="mb-6 text-on-surface/70">
                        Set final scores for matches that started at least 4
                        hours ago. Submitting a score marks the match as ended.
                    </p>

                    {recentMatches.length === 0 ? (
                        <p className="rounded-lg border border-inverse-on-surface bg-surface p-4 text-on-surface/70">
                            No matches are ready to be ended.
                        </p>
                    ) : (
                        <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pb-4 pr-2 lg:max-h-none lg:flex-1">
                            {recentMatches.map((match) => (
                                <MatchResultForm
                                    key={match.id}
                                    tournamentSlug={tournament.slug}
                                    match={match}
                                />
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
};

export default CreateTournamentMatchPage;
