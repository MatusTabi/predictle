import 'server-only';

import { createClient } from '@libsql/client';

import * as schema from '@/db/schema';
import { drizzle } from 'drizzle-orm/libsql';
import { getDatabaseConfiguration } from './config';

const client = createClient(getDatabaseConfiguration());

export const db = drizzle(client, { schema });

// Small infrastructure seam used by the tournament runtime and isolated probes.
export const getDatabase = () => db;

export {
    matches,
    users,
    accounts,
    sessions,
    verificationToken,
    predictions,
    tournamentParticipant,
    tournament,
} from '@/db/schema';

export type {
    Match,
    DbUser,
    Prediction,
    TournamentParticipant,
    Tournament,
} from '@/db/schema';
