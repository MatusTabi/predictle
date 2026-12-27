import type {
    PredictionFailureCodeV2,
    PredictionFailureV2,
} from './contracts/v2';

const messages = {
    validation: 'Invalid input. Check the prediction fields.',
    unauthenticated: 'Sign in to submit a prediction.',
    forbidden: 'This match is not in an accessible tournament.',
    locked: 'Match has already started or is closed. Refresh to see the current state.',
    unavailable:
        'The match schedule or start time is unavailable. Refresh before trying again.',
    unknown: 'Unable to confirm the prediction. Refresh before retrying.',
} satisfies Record<PredictionFailureCodeV2, string>;

export class PredictionError extends Error {
    constructor(readonly code: PredictionFailureCodeV2) {
        super(messages[code]);
    }
}

export const predictionFailure = (error: unknown): PredictionFailureV2 => {
    const code = error instanceof PredictionError ? error.code : 'unknown';

    return { ok: false, code, message: messages[code] };
};
