import { expect, test } from 'bun:test';
import { disabledSportsDbSync } from '@/backend/matches/operations';

test('deprecated sync boundary is disabled without provider/database dependencies', async () => {
    await expect(disabledSportsDbSync()).rejects.toThrow(
        'synchronization is disabled',
    );
});
