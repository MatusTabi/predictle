import type { TournamentInitialDataV1 } from '../contracts/v1.types';

export const tournamentsQueryKey = (viewerId: string | null) =>
    ['tournaments', 'v1', viewerId] as const;

export const getOwnedInitialData = (
    initial: TournamentInitialDataV1,
    viewerId: string | null,
    resolved: boolean,
) => (resolved && initial.viewerId === viewerId ? initial.data : undefined);
