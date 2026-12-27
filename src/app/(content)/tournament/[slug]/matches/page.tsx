import { getTournamentMatchesWithPredictionsV2 } from '@/features/matches/server';
import {
    getTournamentBySlugV2 as getTournamentBySlug,
    getTournamentParticipantsV2 as getTournamentParticipants,
    canAccessTournament,
} from '@/features/tournaments/server';
import { TournamentMatchesContent } from '@/features/matches/ui';
import { Button } from '@/components/ui/button';
import { Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TournamentAccessNotice } from '@/features/tournaments/ui';
import { toBratislavaDateTime } from '@/shared/time';
import { dateSchema } from '@/shared/validation';

type TournamentMatchesPageProps = {
    params: Promise<{ slug: string }>;
    searchParams: Promise<{ date?: string }>;
};

const today = () => {
    return toBratislavaDateTime(new Date()).date;
};

const TournamentMatchesPage = async ({
    params,
    searchParams,
}: TournamentMatchesPageProps) => {
    const [{ slug }, { date }] = await Promise.all([params, searchParams]);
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

    const selectedDate = date ?? today();

    if (!dateSchema.safeParse(selectedDate).success) {
        notFound();
    }

    const [days, participants] = await Promise.all([
        getTournamentMatchesWithPredictionsV2(tournament.id, selectedDate),
        getTournamentParticipants(tournament.id),
    ]);

    return (
        <main className="flex flex-col flex-1 min-w-0 gap-6 p-4 sm:p-6 lg:p-8">
            <section className="relative rounded-lg border border-inverse-on-surface bg-primary-container p-5 sm:p-8">
                <Button
                    asChild
                    className="absolute right-4 top-4 h-12 w-12 px-0 font-semibold text-on-primary sm:w-auto sm:px-4"
                >
                    <Link
                        href={`/tournament/${tournament.slug}/matches/edit`}
                        aria-label="Edit matches"
                        title="Edit matches"
                    >
                        <Pencil className="w-5 h-5" />
                        <span className="hidden sm:inline">Edit matches</span>
                    </Link>
                </Button>
                <span className="inline-flex rounded-full border border-inverse-on-surface bg-surface px-4 py-2 text-sm font-medium text-on-surface">
                    {tournament.category}
                </span>
                <div className="mt-6 pr-0 sm:pr-40">
                    <h1 className="text-3xl font-bold text-on-surface sm:text-5xl">
                        {tournament.title} Matches
                    </h1>
                    <p className="mt-4 max-w-2xl text-on-surface/70">
                        Review every scheduled match by day and compare all
                        submitted user predictions after each match starts.
                    </p>
                </div>
            </section>

            <TournamentMatchesContent
                tournamentSlug={tournament.slug}
                selectedDate={selectedDate}
                days={days}
                participants={participants}
            />
        </main>
    );
};

export default TournamentMatchesPage;
