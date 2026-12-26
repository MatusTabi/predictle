import { invitationPath } from '../contracts/v2';
import type { InvitationCopyResult } from './invitation-sharing.types';

export const copyInvitation = async (
    token: string,
    origin: string,
    writeText: (text: string) => Promise<void>,
): Promise<InvitationCopyResult> => {
    const url = new URL(invitationPath(token), origin).href;

    try {
        await writeText(url);

        return { copied: true, url };
    } catch {
        return { copied: false, url };
    }
};
