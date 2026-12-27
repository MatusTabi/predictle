import ts from 'typescript';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import type { ModuleEdge, SourceMap } from './feature-boundaries.types';

const codeExtensions = /\.[cm]?[jt]sx?$/;

export const collectProjectSources = async (
    root: string,
): Promise<SourceMap> => {
    const sources: SourceMap = new Map();

    const visit = async (directory: string) => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
            const path = join(directory, entry.name);

            if (entry.isDirectory()) {
                await visit(path);
            } else if (codeExtensions.test(entry.name)) {
                sources.set(path, await readFile(path, 'utf8'));
            }
        }
    };

    for (const directory of [
        'src',
        'backend',
        'components',
        'db',
        'lib',
        'auth',
        'tests',
    ]) {
        await visit(resolve(root, directory));
    }

    return sources;
};

const edgesOf = (file: ts.SourceFile): ModuleEdge[] => {
    const edges: ModuleEdge[] = [];

    const visit = (node: ts.Node) => {
        if (
            ts.isImportDeclaration(node) &&
            ts.isStringLiteral(node.moduleSpecifier)
        ) {
            const bindings = node.importClause?.namedBindings;
            const typeOnly =
                node.importClause?.isTypeOnly ||
                (!node.importClause?.name &&
                    bindings &&
                    ts.isNamedImports(bindings) &&
                    bindings.elements.length > 0 &&
                    bindings.elements.every((element) => element.isTypeOnly));

            edges.push({
                specifier: node.moduleSpecifier.text,
                runtime: !typeOnly,
            });
        } else if (
            ts.isExportDeclaration(node) &&
            node.moduleSpecifier &&
            ts.isStringLiteral(node.moduleSpecifier)
        ) {
            const typeOnly =
                node.isTypeOnly ||
                (node.exportClause &&
                    ts.isNamedExports(node.exportClause) &&
                    node.exportClause.elements.length > 0 &&
                    node.exportClause.elements.every(
                        (element) => element.isTypeOnly,
                    ));

            edges.push({
                specifier: node.moduleSpecifier.text,
                runtime: !typeOnly,
            });
        } else if (
            ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
                (ts.isIdentifier(node.expression) &&
                    node.expression.text === 'require')) &&
            node.arguments[0] &&
            ts.isStringLiteral(node.arguments[0])
        ) {
            edges.push({ specifier: node.arguments[0].text, runtime: true });
        }

        ts.forEachChild(node, visit);
    };

    visit(file);

    return edges;
};

export const inspectFeatureBoundaries = (
    sources: SourceMap,
    root: string,
): string[] => {
    const configuration = ts.readConfigFile(
        resolve(root, 'tsconfig.json'),
        ts.sys.readFile,
    );

    if (configuration.error) {
        throw new Error(
            'Cannot read TypeScript configuration for boundary verification.',
        );
    }

    const parsed = ts.parseJsonConfigFileContent(
        configuration.config,
        ts.sys,
        root,
    );
    const host: ts.ModuleResolutionHost = {
        fileExists: (path) =>
            sources.has(resolve(path)) || ts.sys.fileExists(path),
        readFile: (path) => sources.get(resolve(path)) ?? ts.sys.readFile(path),
        directoryExists: ts.sys.directoryExists,
        realpath: (path) => path,
        getCurrentDirectory: () => root,
    };
    const feature = resolve(root, 'src/features/tournaments') + '/';
    const publicFiles = new Set([
        'server.ts',
        'schema.ts',
        'ui.ts',
        'testing.ts',
        'contracts/v1.ts',
        'contracts/v1.types.ts',
        'actions/v1.ts',
        'contracts/v2.ts',
        'contracts/v2.types.ts',
        'actions/v2.ts',
        'contracts/v3.ts',
        'contracts/v3.types.ts',
        'actions/v3.ts',
    ]);
    const failures: string[] = [];
    const matchFeature = resolve(root, 'src/features/matches') + '/';
    const matchPublicFiles = new Set([
        'server.ts',
        'schema.ts',
        'ui.ts',
        'policy.ts',
        'testing.ts',
        'maintenance.ts',
        'contracts/v1.ts',
        'contracts/v1.types.ts',
        'contracts/v2.ts',
        'contracts/v2.types.ts',
        'actions/v2.ts',
    ]);
    const predictionFeature = resolve(root, 'src/features/predictions') + '/';
    const predictionPublicFiles = new Set([
        'server.ts',
        'schema.ts',
        'ui.ts',
        'testing.ts',
        'contracts/v2.ts',
        'contracts/v2.types.ts',
        'actions/v2.ts',
    ]);
    const files = new Map(
        [...sources].map(([path, text]) => [
            path,
            ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
        ]),
    );
    const graph = new Map(
        [...files].map(([path, file]) => [path, edgesOf(file)]),
    );
    const directives = (path: string, value: string) =>
        files
            .get(path)
            ?.statements.some(
                (statement, index) =>
                    index === 0 &&
                    ts.isExpressionStatement(statement) &&
                    ts.isStringLiteral(statement.expression) &&
                    statement.expression.text === value,
            ) ?? false;
    const resolveEdge = (path: string, specifier: string) => {
        const target = ts.resolveModuleName(
            specifier,
            path,
            parsed.options,
            host,
        ).resolvedModule?.resolvedFileName;

        return target ? resolve(target) : null;
    };

    for (const [path, edges] of graph) {
        for (const edge of edges) {
            const target = resolveEdge(path, edge.specifier);

            if (!target?.startsWith(feature) || path.startsWith(feature)) {
                continue;
            }

            const consumer = relative(root, path);
            const targetName = target.slice(feature.length);
            const ownedUnitTest = consumer.startsWith(
                'tests/unit/tournaments/',
            );

            if (!publicFiles.has(targetName) && !ownedUnitTest) {
                failures.push(
                    `${consumer}: private tournament import ${targetName}`,
                );
            }

            if (targetName === 'testing.ts' && !consumer.startsWith('tests/')) {
                failures.push(`${consumer}: fixture interface is test-only`);
            }

            if (
                consumer.startsWith('db/schema/tournament') &&
                targetName !== 'schema.ts'
            ) {
                failures.push(
                    `${consumer}: schema bridge may reference only schema.ts`,
                );
            }
        }
    }

    for (const path of sources.keys()) {
        for (const edge of graph.get(path) ?? []) {
            const target = resolveEdge(path, edge.specifier);

            if (
                target?.startsWith(predictionFeature) &&
                !path.startsWith(predictionFeature)
            ) {
                const consumer = relative(root, path);
                const targetName = target.slice(predictionFeature.length);

                if (
                    !predictionPublicFiles.has(targetName) &&
                    !consumer.startsWith('tests/unit/predictions/')
                ) {
                    failures.push(
                        `${consumer}: private prediction import ${targetName}`,
                    );
                }

                if (
                    targetName === 'testing.ts' &&
                    !consumer.startsWith('tests/')
                ) {
                    failures.push(
                        `${consumer}: prediction fixture interface is test-only`,
                    );
                }

                if (
                    consumer === 'db/schema/prediction.ts' &&
                    targetName !== 'schema.ts'
                ) {
                    failures.push(
                        `${consumer}: prediction schema bridge may reference only schema.ts`,
                    );
                }
            }

            if (
                !target?.startsWith(matchFeature) ||
                path.startsWith(matchFeature)
            ) {
                continue;
            }

            const consumer = relative(root, path);
            const targetName = target.slice(matchFeature.length);

            if (
                !matchPublicFiles.has(targetName) &&
                !consumer.startsWith('tests/unit/matches/')
            ) {
                failures.push(
                    `${consumer}: private match import ${targetName}`,
                );
            }

            if (targetName === 'testing.ts' && !consumer.startsWith('tests/')) {
                failures.push(
                    `${consumer}: match fixture interface is test-only`,
                );
            }

            if (
                consumer === 'db/schema/match.ts' &&
                targetName !== 'schema.ts'
            ) {
                failures.push(
                    `${consumer}: match schema bridge may reference only schema.ts`,
                );
            }
        }

        const contract =
            (path.startsWith(feature) &&
                /^contracts\/v\d+\.ts$/.test(path.slice(feature.length))) ||
            (path.startsWith(matchFeature) &&
                /^contracts\/v\d+\.ts$/.test(
                    path.slice(matchFeature.length),
                )) ||
            (path.startsWith(predictionFeature) &&
                /^contracts\/v\d+\.ts$/.test(
                    path.slice(predictionFeature.length),
                ));

        if (!contract && !directives(path, 'use client')) {
            continue;
        }

        const visited = new Set<string>();
        const visit = (current: string) => {
            if (visited.has(current)) {
                return;
            }

            visited.add(current);

            if (directives(current, 'use server')) {
                if (contract) {
                    failures.push(
                        `${relative(root, path)}: contract reaches a Server Action`,
                    );
                }

                return;
            }

            for (const edge of graph.get(current) ?? []) {
                if (!edge.runtime) {
                    continue;
                }

                const target = resolveEdge(current, edge.specifier);

                if (
                    target?.startsWith(predictionFeature) &&
                    /^(?:repository|runtime|server|testing)\.ts$/.test(
                        target.slice(predictionFeature.length),
                    )
                ) {
                    failures.push(
                        `${relative(root, path)}: client graph reaches server prediction module ${relative(root, target)}`,
                    );
                }

                if (
                    target?.startsWith(matchFeature) &&
                    /^(?:maintenance|backfill|repository|runtime|server)\.ts$/.test(
                        target.slice(matchFeature.length),
                    )
                ) {
                    failures.push(
                        `${relative(root, path)}: client graph reaches server match module ${relative(root, target)}`,
                    );
                }

                if (
                    ['server-only', 'next/headers', 'next/cache'].includes(
                        edge.specifier,
                    )
                ) {
                    failures.push(
                        `${relative(root, path)}: client graph reaches ${relative(root, current)} (${edge.specifier})`,
                    );
                }

                if (target && sources.has(target)) {
                    visit(target);
                }
            }
        };

        visit(path);
    }

    return failures;
};
