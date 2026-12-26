import type { MatchDTO } from '@/backend/matches/types';

export type AddMatchFormProps = { tournamentSlug: string };

export type MatchResultFormProps = AddMatchFormProps & { match: MatchDTO };
