'use client';

import { Button } from '@/shared/ui/button';
import type { TournamentReadErrorProps } from '../../tournament-pages.types';

export default function TournamentSettingsReadError({
    reset,
}: TournamentReadErrorProps) {
    return (
        <section className="flex flex-col gap-4 p-8">
            <p role="alert">
                Unable to load joining settings. Please try again.
            </p>
            <Button onClick={reset} className="min-h-12 self-start">
                Try again
            </Button>
        </section>
    );
}
