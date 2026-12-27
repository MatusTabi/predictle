'use client';

import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

import type { MatchDTO } from '@/backend/matches/types';
import Matches from '@/components/card/matches/matches';
import { CalendarNavigator } from '@/shared/ui/calendar-navigator';

type TournamentPredictionsContentProps = {
    tournamentSlug: string;
    selectedDate: string;
    matches: MatchDTO[];
};

const TournamentPredictionsContent = ({
    tournamentSlug,
    selectedDate,
    matches,
}: TournamentPredictionsContentProps) => {
    const router = useRouter();

    return (
        <div className="flex flex-col gap-4">
            <CalendarNavigator
                value={selectedDate}
                onChange={(date) => {
                    startTransition(() => {
                        router.push(
                            `/tournament/${tournamentSlug}/predictions?date=${date}`,
                        );
                    });
                }}
            />
            {matches.length === 0 ? (
                <div className="border border-inverse-on-surface rounded-lg p-8 text-on-surface/70">
                    No matches are scheduled for this tournament on this date.
                </div>
            ) : (
                <Matches matches={matches} />
            )}
        </div>
    );
};

export default TournamentPredictionsContent;
