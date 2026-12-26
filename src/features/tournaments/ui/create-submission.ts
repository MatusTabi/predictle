import type {
    CreateTournamentV2Input,
    TournamentDetailV2,
    TournamentResultV2,
} from '../contracts/v2.types';
import type { CreateSubmissionDependencies } from './create-submission.types';

/** Creation form event workflow; contains no React, session or database state. */
export const submitTournamentForm = async (
    input: CreateTournamentV2Input,
    dependencies: CreateSubmissionDependencies,
) => {
    let result: TournamentResultV2<TournamentDetailV2>;

    try {
        result = await dependencies.create(input);
    } catch {
        const message =
            'Unable to confirm tournament creation. Refresh before retrying.';

        dependencies.rootError(message);
        dependencies.notify?.({ title: message, variant: 'error' });

        return;
    }

    if (!result.ok) {
        for (const field of [
            'name',
            'category',
            'startDate',
            'joiningMode',
        ] as const) {
            const message = result.fieldErrors?.[field];

            if (message) {
                dependencies.fieldError(field, message);
            }
        }

        const message =
            result.code === 'PERSISTENCE_ERROR'
                ? 'Unable to confirm tournament creation. Refresh before retrying.'
                : result.message;

        dependencies.rootError(message);
        dependencies.notify?.({ title: message, variant: 'error' });

        return;
    }

    let refreshWarning = Boolean(result.refreshWarning);

    try {
        await dependencies.invalidate();
    } catch {
        refreshWarning = true;

        // The write already succeeded. Do not invite a duplicate creation retry.
        dependencies.rootError(
            'Tournament created. The list could not refresh; opening the tournament.',
        );
    }

    dependencies.notify?.({
        title: 'Tournament created.',
        description: refreshWarning
            ? 'Some data could not refresh. Opening your tournament.'
            : undefined,
        variant: refreshWarning ? 'warning' : 'success',
    });
    dependencies.navigate(`/tournament/${result.data.slug}`);
    dependencies.refresh();
};
