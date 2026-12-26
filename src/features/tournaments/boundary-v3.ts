import type { createTournamentOperations } from './operations';
import { safeTournamentResultV2 } from './boundary-v2';
import type { ActiveInvitation } from './tournament.types';
import type {
    InvitationV3,
    TournamentResultV3,
    TournamentSettingsV3,
} from './contracts/v3.types';

const invitationV3 = (value: ActiveInvitation): InvitationV3 => ({
    token: value.token,
    expiresAt: value.expiresAt,
});

/** Only settings and invitation management move to v3. There is no revoke API. */
export const createTournamentBoundaryV3 = (
    operations: ReturnType<typeof createTournamentOperations>,
) => ({
    getSettingsV3: (
        input: unknown,
    ): Promise<TournamentResultV3<TournamentSettingsV3>> =>
        safeTournamentResultV2(async () => {
            const settings = await operations.getSettings(input);

            return {
                tournamentId: settings.tournamentId,
                joiningMode: settings.joiningMode,
                invitation: settings.invitation
                    ? invitationV3(settings.invitation)
                    : null,
            };
        }),

    updateSettingsV3: (
        input: unknown,
    ): Promise<TournamentResultV3<{ success: boolean }>> =>
        safeTournamentResultV2(() => operations.updateSettings(input)),

    createInvitationV3: (
        input: unknown,
    ): Promise<TournamentResultV3<InvitationV3>> =>
        safeTournamentResultV2(async () =>
            invitationV3(await operations.createInvitation(input)),
        ),
});
