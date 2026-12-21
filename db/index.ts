import 'server-only';

import { createClient } from '@libsql/client';

import * as schema from './schema';
import { drizzle } from 'drizzle-orm/libsql';
import { getDatabaseConfiguration } from '@/lib/server/config';

const client = createClient(getDatabaseConfiguration());

export const db = drizzle(client, { schema });

export {
    matches,
    users,
    accounts,
    sessions,
    verificationToken,
    predictions,
    tournamentParticipant,
    tournament,
} from './schema';

export type {
    Match,
    DbUser,
    Prediction,
    TournamentParticipant,
    Tournament,
} from './schema';
