import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import {
    collectProjectSources,
    inspectFeatureBoundaries,
} from '../support/feature-boundaries';

const root = resolve(import.meta.dir, '../..');

test('application and cross-feature tests use only supported tournament surfaces', async () => {
    expect(
        inspectFeatureBoundaries(await collectProjectSources(root), root),
    ).toEqual([]);
});

test('private aliases, relative reexports, and production use of the fixture seam are rejected', async () => {
    const sources = await collectProjectSources(root);

    sources.set(
        resolve(root, 'backend/boundary-negative.ts'),
        `
        export { createTournamentOperations } from '@/features/tournaments/operations';
        export { createTournamentRepository } from '../src/features/tournaments/repository';
        import { createTournamentFixture } from '@/features/tournaments/testing';
    `,
    );

    const failures = inspectFeatureBoundaries(sources, root);

    expect(
        failures.filter((failure) => failure.includes('boundary-negative.ts')),
    ).toHaveLength(3);
});

test('transitive client imports cannot hide live server modules behind reexports', async () => {
    const sources = await collectProjectSources(root);

    sources.set(
        resolve(root, 'src/shared/negative-client.ts'),
        `'use client'; export * from './negative-bridge';`,
    );
    sources.set(
        resolve(root, 'src/shared/negative-bridge.ts'),
        `export * from './server/database';`,
    );

    expect(
        inspectFeatureBoundaries(sources, root).some(
            (failure) =>
                failure.includes('negative-client.ts') &&
                failure.includes('server/database.ts'),
        ),
    ).toBe(true);
});
