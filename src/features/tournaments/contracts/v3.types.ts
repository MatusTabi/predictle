import type { JoiningModeV2 } from './v2.types';

export type {
    JoiningModeV2 as JoiningModeV3,
    InvitationV2 as InvitationV3,
    TournamentSettingsV2 as TournamentSettingsV3,
    TournamentResultV2 as TournamentResultV3,
} from './v2.types';

export type TournamentReferenceV3Input = { tournamentId: string };

export type TournamentSettingsV3Input = TournamentReferenceV3Input & {
    joiningMode: JoiningModeV2;
};
