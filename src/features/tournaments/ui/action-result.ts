import type { TournamentResultV2 } from '../contracts/v2.types';

export const unwrapTournamentResultV2 = <T>(
    result: TournamentResultV2<T>,
): T => {
    if (!result.ok) {
        throw new Error(result.message);
    }

    return result.data;
};
