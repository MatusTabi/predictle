export {
    createTournamentInputSchema as createTournamentV2Schema,
    tournamentReferenceSchema as joinTournamentV2Schema,
    tournamentSettingsSchema as tournamentSettingsV2Schema,
    invitationReferenceSchema as invitationReferenceV2Schema,
    invitationJoinSchema as invitationJoinV2Schema,
    invitationPath,
} from '../invitation.rules';

export type {
    CreateTournamentV2Input,
    TournamentV2,
    TournamentDetailV2,
    TournamentsV2,
    TournamentInitialDataV2,
    TournamentSettingsV2,
    InvitationV2,
    TournamentResultV2,
    TournamentParticipantV2,
    JoiningModeV2,
} from './v2.types';
