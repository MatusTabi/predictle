export type ScoringResult = {
    finishedPredictions: number;
    updatedParticipants: number;
};

export type CronDependencies = {
    getSecret: () => string | undefined;
    score: () => Promise<ScoringResult>;
};
