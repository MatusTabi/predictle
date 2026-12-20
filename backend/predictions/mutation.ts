'use client';

import { useMutation } from '@tanstack/react-query';

import { submitPredictionAction } from './action';
import type { SubmitPredictionInput } from './prediction.types';

export const useSubmitPredictionMutation = () => {
    return useMutation({
        mutationFn: async (payload: SubmitPredictionInput) => {
            return await submitPredictionAction(payload);
        },
    });
};
