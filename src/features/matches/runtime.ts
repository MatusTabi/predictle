import 'server-only';

import { auth } from '@/auth/auth';
import { revalidatePath } from 'next/cache';
import { getDatabase } from '@/shared/server/database';
import {
    getTournamentBySlug,
    requireParticipant,
} from '@/features/tournaments/server';
import { createMatchOperations } from './operations';
import { createMatchRepository } from './repository';
import { createMatchBoundaryV2 } from './boundary';
import { matchNow } from './clock';

export const getMatchFeature = () => {
    const operations = createMatchOperations({
        repository: createMatchRepository(getDatabase()),
        getUserId: async () => (await auth())?.user?.id ?? null,
        getTournamentBySlug,
        requireParticipant,
        now: matchNow,
    });

    return {
        operations,
        v2: createMatchBoundaryV2({
            operations,
            revalidate: (slug) =>
                revalidatePath(`/tournament/${slug}`, 'layout'),
        }),
    };
};
