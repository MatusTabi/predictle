import 'server-only';

import { db } from '@/db';
import { createTournamentRepository } from './repository.factory';

export const tournamentRepository = createTournamentRepository(db);
