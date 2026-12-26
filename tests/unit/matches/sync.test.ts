import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

test('retired provider client, adapter and response schema are absent', () => {
    for (const file of [
        'lib/sportsdb/sportdb.client.ts',
        'backend/matches/repository.ts',
        'backend/matches/schema.ts',
    ]) {
        expect(existsSync(resolve(import.meta.dir, '../../..', file))).toBe(
            false,
        );
    }
});
