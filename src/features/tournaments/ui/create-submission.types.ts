import type {
    CreateTournamentV2Input,
    TournamentDetailV2,
    TournamentResultV2,
} from '../contracts/v2.types';

export type CreateSubmissionDependencies = {
    create: (
        input: CreateTournamentV2Input,
    ) => Promise<TournamentResultV2<TournamentDetailV2>>;
    fieldError: (field: keyof CreateTournamentV2Input, message: string) => void;
    rootError: (message: string) => void;
    invalidate: () => Promise<unknown>;
    navigate: (url: string) => void;
    refresh: () => void;
};
