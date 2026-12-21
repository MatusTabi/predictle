import type { TournamentParticipant } from '@/db/schema';
import type { TournamentParticipantDTO } from './types';

export const tournamentParticipantEntityToDTOList = (
    entities: TournamentParticipant[],
): TournamentParticipantDTO[] => {
    return entities.map((entity) => ({
        ...entity,
    }));
};
