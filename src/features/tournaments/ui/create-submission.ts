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
        dependencies.rootError(
            'Unable to create the tournament. Please try again.',
        );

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

        dependencies.rootError(result.message);

        return;
    }

    try {
        await dependencies.invalidate();
    } catch {
        // The write already succeeded. Do not invite a duplicate creation retry.
        dependencies.rootError(
            'Tournament created. The list could not refresh; opening the tournament.',
        );
    }

    dependencies.navigate(`/tournament/${result.data.slug}`);
    dependencies.refresh();
};
