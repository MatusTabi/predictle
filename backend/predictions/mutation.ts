'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/ui/toast';
import { ActionFeedbackError } from '@/shared/ui/action-feedback';

import { submitPredictionV1 } from './actions/v1';
import type {
    SubmitPredictionV1Input,
    PredictionResultV1,
} from './contracts/v1';

export const useSubmitPredictionMutation = () => {
    const notify = useToast();

    const router = useRouter();

    return useMutation({
        retry: false,
        mutationFn: async (payload: SubmitPredictionV1Input) => {
            let result: PredictionResultV1;

            try {
                result = await submitPredictionV1(payload);
            } catch {
                throw new ActionFeedbackError(
                    'Unable to confirm the prediction. Refresh before retrying.',
                );
            }

            if (!result.ok) {
                throw new ActionFeedbackError(result.message);
            }

            return { ...result.data, refreshWarning: result.refreshWarning };
        },
        onSuccess: (result) => {
            notify({
                title: 'Prediction saved.',
                description: result.refreshWarning
                    ? 'Some data could not refresh. Refresh the page before making further changes.'
                    : undefined,
                variant: result.refreshWarning ? 'warning' : 'success',
            });
            router.refresh();
        },
        onError: (error) =>
            notify({
                title:
                    error instanceof ActionFeedbackError
                        ? error.message
                        : 'Unable to confirm the prediction. Refresh before retrying.',
                variant: 'error',
            }),
    });
};
