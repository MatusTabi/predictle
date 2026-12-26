import { incrementParticipantTotalPredictions as incrementTotalPredictions } from './repository';

export const incrementParticipantTotalPredictions = async (
    userId: string,
    tournamentId: string,
): Promise<void> => {
    await incrementTotalPredictions(userId, tournamentId);
};
