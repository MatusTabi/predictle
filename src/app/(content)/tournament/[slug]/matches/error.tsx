'use client';

import { Button } from '@/shared/ui/button';
import type { TournamentReadErrorProps } from '../../tournament-pages.types';

export default function MatchReadError({ reset }: TournamentReadErrorProps) {
    return (
        <section className="flex flex-col items-start gap-4 p-8 text-on-surface">
            <h1 className="text-2xl font-bold">Unable to load matches</h1>
            <p role="alert">
                The schedule is unavailable. Try again; if this persists, its
                start times may need maintenance.
            </p>
            <Button type="button" onClick={reset}>
                Try again
            </Button>
        </section>
    );
}
