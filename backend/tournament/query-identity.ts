import type { TournamentInitialData } from './tournament.types';

export const tournamentsQueryKey = (viewerId: string | null) =>
    ['tournaments', viewerId] as const;

export const getOwnedInitialData = (
    initial: TournamentInitialData,
    viewerId: string | null,
    resolved: boolean,
) => (resolved && initial.viewerId === viewerId ? initial.data : undefined);
