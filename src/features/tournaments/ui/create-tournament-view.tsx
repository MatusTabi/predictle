import CreateTournamentForm from './create-tournament-form';

const CreateTournamentView = () => (
    <main className="flex flex-col flex-1 min-w-0 gap-6 p-4 sm:p-6 lg:p-8">
        <section className="border border-inverse-on-surface rounded-lg p-5 sm:p-8 bg-primary-container">
            <h1 className="text-3xl sm:text-5xl font-bold text-on-surface">
                Create Tournament
            </h1>
            <p className="mt-4 text-on-surface/70">
                Start a tournament for your group. After creating it, join to
                take part in predictions.
            </p>
        </section>
        <CreateTournamentForm />
    </main>
);

export default CreateTournamentView;
