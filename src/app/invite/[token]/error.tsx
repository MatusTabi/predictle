'use client';

import { Button } from '@/shared/ui/button';
import type { InvitationReadErrorProps } from '../invite-pages.types';

export default function InvitationReadError({
    reset,
}: InvitationReadErrorProps) {
    return (
        <section className="flex flex-col gap-4 p-8">
            <p role="alert">Unable to load the invitation. Please try again.</p>
            <Button onClick={reset} className="min-h-12 self-start">
                Try again
            </Button>
        </section>
    );
}
