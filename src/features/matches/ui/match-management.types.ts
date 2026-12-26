import type { MatchV2 } from '../contracts/v2';
import type { MatchDayV2 } from '../contracts/v2';
import type { TournamentTableRow } from '@/backend/leaderboard/types';

export type AddMatchFormProps = { tournamentSlug: string };

export type MatchResultFormProps = AddMatchFormProps & { match: MatchV2 };

export type TournamentMatchesContentProps = {
    tournamentSlug: string;
    selectedDate: string;
    days: MatchDayV2[];
    participants: TournamentTableRow[];
};
