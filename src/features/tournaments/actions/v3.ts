'use server';

import { runTournamentMutation } from '../mutation';

export const updateTournamentSettingsV3 = async (input: unknown) =>
    runTournamentMutation((feature) => feature.v3.updateSettingsV3(input));

export const createInvitationV3 = async (input: unknown) =>
    runTournamentMutation((feature) => feature.v3.createInvitationV3(input));
