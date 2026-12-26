import { expect, test } from 'bun:test';
import { resolve, relative } from 'node:path';
import { getSortedRoutes } from 'next/dist/shared/lib/router/utils/sorted-routes';
import { getRouteMatcher } from 'next/dist/shared/lib/router/utils/route-matcher';
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex';
import { collectProjectSources } from '../support/feature-boundaries';

test('Next route precedence preserves a legal invite tournament slug and separates bearer URLs', async () => {
    const root = resolve(import.meta.dir, '../..');
    const sources = await collectProjectSources(root);
    const app = resolve(root, 'src/app');
    const routes = getSortedRoutes(
        [...sources.keys()]
            .filter(
                (path) =>
                    path.startsWith(app + '/') && path.endsWith('/page.tsx'),
            )
            .map(
                (path) =>
                    '/' +
                    relative(app, path)
                        .replace(/\/page\.tsx$/, '')
                        .split('/')
                        .filter((segment) => !segment.startsWith('('))
                        .join('/'),
            ),
    );
    const match = (url: string) =>
        routes.find((route) => getRouteMatcher(getRouteRegex(route))(url));

    expect(match('/tournament/invite')).toBe('/tournament/[slug]');
    expect(match('/tournament/invite/matches')).toBe(
        '/tournament/[slug]/matches',
    );
    expect(match('/tournament/invite/matches/edit')).toBe(
        '/tournament/[slug]/matches/edit',
    );
    expect(match('/tournament/invite/predictions')).toBe(
        '/tournament/[slug]/predictions',
    );
    expect(match('/tournament/invite/settings')).toBe(
        '/tournament/[slug]/settings',
    );
    expect(match(`/invite/${'a'.repeat(64)}`)).toBe('/invite/[token]');
});
