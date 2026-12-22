import type {
    TournamentErrorCode,
    TournamentFieldErrors,
} from './tournament.types';

export class TournamentError extends Error {
    constructor(
        readonly code: TournamentErrorCode,
        message: string,
        readonly fieldErrors?: TournamentFieldErrors,
    ) {
        super(message);
    }
}
