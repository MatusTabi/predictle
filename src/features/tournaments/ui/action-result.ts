import type { TournamentResultV1 } from '../contracts/v1.types';

export const unwrapTournamentResultV1 = <T>(
    result: TournamentResultV1<T>,
): T => {
    if (!result.ok) {
        throw new Error(result.message);
    }

    return result.data;
};
