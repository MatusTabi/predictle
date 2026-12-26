import type { TournamentInitialDataV2 } from '../contracts/v2.types';

export const tournamentsQueryKey = (viewerId: string | null) =>
    ['tournaments', 'v2', viewerId] as const;

export const getOwnedInitialData = (
    initial: TournamentInitialDataV2,
    viewerId: string | null,
    resolved: boolean,
) => (resolved && initial.viewerId === viewerId ? initial.data : undefined);
