import { getMatchesForPredictionDayV1 as getTournamentMatchesByDate } from '@/features/matches/server';
import {
    canAccessTournament,
    getTournamentBySlugV2 as getTournamentBySlug,
} from '@/features/tournaments/server';
import { toBratislavaDateTime } from '@/shared/time';
import { dateSchema } from '@/shared/validation';
import { TournamentAccessNotice } from '@/features/tournaments/ui';
import GlobalLeaders from '@/components/card/global-leaders';
import MyPredictions from '@/components/card/my-predictions';
import TournamentPredictionsContent from '@/components/tournament/tournament-predictions-content';
import { notFound } from 'next/navigation';

type TournamentPredictionsPageProps = {
    params: Promise<{ slug: string }>;
    searchParams: Promise<{ date?: string }>;
};

const today = () => {
    return toBratislavaDateTime(new Date()).date;
};

const TournamentPredictionsPage = async ({
    params,
    searchParams,
}: TournamentPredictionsPageProps) => {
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
    const matches = await getTournamentMatchesByDate(
        tournament.id,
        selectedDate,
    );

    return (
        <main className="flex flex-col flex-1 min-w-0 gap-6 p-8">
            <section className="border border-inverse-on-surface rounded-lg p-8 bg-primary-container">
                <h1 className="text-5xl font-bold text-on-surface">
                    {tournament.title} Predictions
                </h1>
                <p className="mt-4 text-on-surface/70">
                    Choose a date and submit predictions for tournament matches.
                </p>
            </section>
            <div className="flex flex-col gap-4 lg:flex-row">
                <div className="w-full lg:w-3/5">
                    <TournamentPredictionsContent
                        tournamentSlug={tournament.slug}
                        selectedDate={selectedDate}
                        matches={matches}
                    />
                </div>
                <div className="flex w-full flex-col gap-2 lg:w-2/5">
                    <MyPredictions />
                    <GlobalLeaders />
                </div>
            </div>
        </main>
    );
};

export default TournamentPredictionsPage;
