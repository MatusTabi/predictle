import PredictionCallout from './prediction-callout';
import { Button } from '@/shared/ui/button';
import { CalendarDays, Pencil, Users } from 'lucide-react';
import Link from 'next/link';
import TournamentAccessNotice from './access-notice';
import { formatTournamentStart } from '../tournament.rules';
import type { TournamentDetailViewProps } from './tournament-ui.types';

const TournamentDetailView = ({
    tournament,
    canAccess,
    leaderboard,
}: TournamentDetailViewProps) => {
    const startDate = formatTournamentStart(tournament.startDate);

    return (
        <main className="flex flex-col flex-1 min-w-0 gap-6 p-4 sm:p-6 lg:p-8">
            <section className="border border-inverse-on-surface rounded-lg p-8 bg-primary-container relative">
                {canAccess && (
                    <div className="absolute right-4 top-4 flex gap-2">
                        <Button
                            asChild
                            className="h-12 w-12 px-0 font-semibold text-on-primary sm:w-auto sm:px-4"
                        >
                            <Link
                                href={`/tournament/${tournament.slug}/matches`}
                                aria-label="View matches"
                                title="View matches"
                            >
                                <CalendarDays className="w-5 h-5" />
                                <span className="hidden sm:inline">
                                    Matches
                                </span>
                            </Link>
                        </Button>
                        <Button
                            asChild
                            className="h-12 w-12 px-0 font-semibold text-on-primary sm:w-auto sm:px-4"
                        >
                            <Link
                                href={`/tournament/${tournament.slug}/matches/edit`}
                                aria-label="Edit matches"
                                title="Edit matches"
                            >
                                <Pencil className="w-5 h-5" />
                                <span className="hidden sm:inline">
                                    Edit matches
                                </span>
                            </Link>
                        </Button>
                    </div>
                )}
                <div className="flex flex-wrap gap-2">
                    <span className="self-start bg-surface text-on-surface px-4 py-2 rounded-full border border-inverse-on-surface text-sm font-medium">
                        {tournament.category}
                    </span>
                </div>
                <div className="mt-6 pr-0 sm:pr-40">
                    <h1 className="text-3xl sm:text-5xl font-bold text-on-surface break-words">
                        {tournament.title}
                    </h1>
                </div>
                <div className="flex flex-wrap gap-6 mt-6 text-on-surface/70">
                    <span>{startDate}</span>
                    <span className="flex items-center gap-2">
                        <Users className="w-5 h-5" />
                        {tournament.players}{' '}
                        {tournament.players === 1 ? 'player' : 'players'}
                    </span>
                </div>
            </section>

            {canAccess ? (
                <>
                    <Link
                        href={`/tournament/${tournament.slug}/settings`}
                        className="self-start rounded-lg border border-inverse-on-surface px-5 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                        Joining settings and invitations
                    </Link>
                    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
                        <section className="border border-inverse-on-surface rounded-lg p-8 min-w-0 overflow-x-auto">
                            <h2 className="text-2xl font-bold text-on-surface mb-4">
                                Leaderboard
                            </h2>
                            {leaderboard}
                        </section>
                        <PredictionCallout tournamentSlug={tournament.slug} />
                    </div>
                </>
            ) : (
                <TournamentAccessNotice tournament={tournament} />
            )}
        </main>
    );
};

export default TournamentDetailView;
