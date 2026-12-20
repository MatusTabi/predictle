import 'server-only';

import { db } from '@/db';
import { createPredictionRepository } from './repository.factory';

export const predictionRepository = createPredictionRepository(db);
