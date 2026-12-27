import type { PredictionDayResultV2 } from './contracts/v2';
import type { MatchV2 } from '@/features/matches/contracts/v2';

export type PredictionDayProps = {
    tournamentId: string;
    tournamentSlug: string;
    date: string;
};

export type PredictionContentProps = Omit<
    PredictionDayProps,
    'tournamentId'
> & {
    result: PredictionDayResultV2;
};

export type PredictionCardProps = {
    viewerId: string;
    tournamentId: string;
    match: MatchV2;
};

export type PredictionFormValues = {
    homeScore: string;
    awayScore: string;
};
