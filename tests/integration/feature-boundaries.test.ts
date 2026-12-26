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

test('v2 contracts cannot conceal server implementation through transitive imports', async () => {
    const sources = await collectProjectSources(root);

    sources.set(
        resolve(root, 'src/features/tournaments/contracts/v2.ts'),
        `export * from '../negative-bridge';`,
    );
    sources.set(
        resolve(root, 'src/features/tournaments/negative-bridge.ts'),
        `export * from '@/shared/server/database';`,
    );

    expect(
        inspectFeatureBoundaries(sources, root).some(
            (failure) =>
                failure.includes('contracts/v2.ts') &&
                failure.includes('server/database.ts'),
        ),
    ).toBe(true);
});

test('active tournament pages and UI use v2 rather than deprecated v1 contracts', async () => {
    const sources = await collectProjectSources(root);
    const active = [...sources].filter(
        ([path]) =>
            path.startsWith(resolve(root, 'src/app') + '/') ||
            path.startsWith(resolve(root, 'src/features/tournaments/ui') + '/'),
    );

    expect(
        active
            .filter(([, text]) =>
                /\b(?:get|join|create)Tournament\w*V1\b|contracts\/v1|actions\/v1/.test(
                    text,
                ),
            )
            .map(([path]) => path),
    ).toEqual([]);
});
