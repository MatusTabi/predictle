import type { Metadata } from 'next';
import { getInvitationPageV2 } from '@/features/tournaments/server';
import { InvitationView } from '@/features/tournaments/ui';
import type { InvitationPageProps } from '../invite-pages.types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Tournament invitation',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
};

export default async function InvitationPage({ params }: InvitationPageProps) {
    const { token } = await params;
    const preview = await getInvitationPageV2(token);

    return <InvitationView token={token} {...preview} />;
}
