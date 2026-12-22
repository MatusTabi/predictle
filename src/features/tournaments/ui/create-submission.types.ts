import type {
    CreateTournamentV1Input,
    TournamentDetailV1,
    TournamentResultV1,
} from '../contracts/v1.types';

export type CreateSubmissionDependencies = {
    create: (
        input: CreateTournamentV1Input,
    ) => Promise<TournamentResultV1<TournamentDetailV1>>;
    fieldError: (field: keyof CreateTournamentV1Input, message: string) => void;
    rootError: (message: string) => void;
    invalidate: () => Promise<unknown>;
    navigate: (url: string) => void;
    refresh: () => void;
};
