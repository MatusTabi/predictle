import type { Client, InStatement } from '@libsql/client';
import { backfillSourceSchema } from './backfill.schema';
import { bratislavaLocalToInstant } from './policy';
import type { MatchStartBackfillPlan } from './backfill.types';

const preservedColumns = [
    'id',
    'externalId',
    'homeTeam',
    'awayTeam',
    'homeScore',
    'awayScore',
    'date',
    'time',
    'tournamentId',
    'group',
] as const;

const sourceColumns = [...preservedColumns, 'starts_at'] as const;

const quoted = (name: string) => `"${name}"`;

const preservedSelection = preservedColumns.map(quoted).join(', ');

const sourceSelection = sourceColumns.map(quoted).join(', ');

/** No environment/target discovery: callers supply the deliberately selected client. */
export const createMatchStartBackfill = (client: Client) => ({
    preview: async (): Promise<MatchStartBackfillPlan> => {
        const [result] = await client.batch(
            [`SELECT ${sourceSelection} FROM matches ORDER BY id`],
            'read',
        );

        return result.rows.map((row) => {
            const source = backfillSourceSchema.parse(row);

            const startsAt = bratislavaLocalToInstant(
                `${source.date}T${source.time}`,
            );

            if (source.starts_at !== null && source.starts_at !== startsAt) {
                throw new Error(
                    'Existing canonical start conflicts with the confirmed source. Reconcile before backfill.',
                );
            }

            return { source, startsAt };
        });
    },

    apply: async (plan: MatchStartBackfillPlan) => {
        // Validate even a modified/deserialized plan before constructing the batch.
        const entries = plan.map((entry) => {
            const source = backfillSourceSchema.parse(entry.source);

            const converted = bratislavaLocalToInstant(
                `${source.date}T${source.time}`,
            );

            if (
                entry.startsAt !== converted ||
                (source.starts_at !== null && source.starts_at !== converted)
            ) {
                throw new Error(
                    'Backfill plan does not match the confirmed source conversion.',
                );
            }

            return { source, startsAt: converted };
        });

        // Names are generated internally; source values are always bound parameters.
        const prefix = `match_backfill_${crypto.randomUUID().replaceAll('-', '')}`;

        const planTable = quoted(`${prefix}_plan`);

        const beforeMatches = quoted(`${prefix}_matches`);

        const beforePredictions = quoted(`${prefix}_predictions`);

        const guard = quoted(`${prefix}_guard`);

        const assertSql = (condition: string) =>
            `INSERT INTO ${guard} SELECT CASE WHEN (${condition}) THEN 1 ELSE 0 END`;

        const statements: InStatement[] = [
            `CREATE TEMP TABLE ${guard} (ok integer NOT NULL CHECK (ok = 1))`,
            `CREATE TEMP TABLE ${planTable} AS SELECT ${sourceSelection}, starts_at AS desired_start FROM matches WHERE 0`,
            `CREATE TEMP TABLE ${beforeMatches} AS SELECT ${preservedSelection} FROM matches`,
            `CREATE TEMP TABLE ${beforePredictions} AS SELECT * FROM predictions`,
        ];

        for (let offset = 0; offset < entries.length; offset += 50) {
            const chunk = entries.slice(offset, offset + 50);

            statements.push({
                sql: `INSERT INTO ${planTable} (${sourceSelection}, desired_start) VALUES ${chunk.map(() => `(${sourceColumns.map(() => '?').join(', ')}, ?)`).join(', ')}`,
                args: chunk.flatMap((entry) => [
                    ...sourceColumns.map((column) => entry.source[column]),
                    entry.startsAt,
                ]),
            });
        }

        statements.push(
            assertSql(`(SELECT count(*) FROM ${planTable}) = (SELECT count(*) FROM matches)
                AND (SELECT count(DISTINCT id) FROM ${planTable}) = (SELECT count(*) FROM ${planTable})
                AND NOT EXISTS (SELECT ${preservedSelection} FROM matches EXCEPT SELECT ${preservedSelection} FROM ${planTable})
                AND NOT EXISTS (SELECT ${preservedSelection} FROM ${planTable} EXCEPT SELECT ${preservedSelection} FROM matches)
                AND NOT EXISTS (SELECT 1 FROM matches m JOIN ${planTable} p ON m.id = p.id
                    WHERE NOT (m.starts_at IS p.starts_at OR (p.starts_at IS NULL AND m.starts_at IS p.desired_start)))`),
        );

        const updateIndex = statements.length;

        statements.push(
            `UPDATE matches SET starts_at = (SELECT desired_start FROM ${planTable} p WHERE p.id = matches.id) WHERE starts_at IS NULL`,
            assertSql(`(SELECT count(*) FROM matches) = (SELECT count(*) FROM ${planTable})
                AND NOT EXISTS (SELECT 1 FROM matches m LEFT JOIN ${planTable} p ON m.id = p.id WHERE p.id IS NULL OR NOT (m.starts_at IS p.desired_start))`),
            assertSql(`(SELECT count(*) FROM matches) = (SELECT count(*) FROM ${beforeMatches})
                AND NOT EXISTS (SELECT ${preservedSelection} FROM matches EXCEPT SELECT * FROM ${beforeMatches})
                AND NOT EXISTS (SELECT * FROM ${beforeMatches} EXCEPT SELECT ${preservedSelection} FROM matches)`),
            assertSql(`(SELECT count(*) FROM predictions) = (SELECT count(*) FROM ${beforePredictions})
                AND NOT EXISTS (SELECT * FROM predictions EXCEPT SELECT * FROM ${beforePredictions})
                AND NOT EXISTS (SELECT * FROM ${beforePredictions} EXCEPT SELECT * FROM predictions)`),
            assertSql('NOT EXISTS (SELECT * FROM pragma_foreign_key_check)'),
            assertSql(
                "NOT EXISTS (SELECT * FROM pragma_integrity_check WHERE integrity_check <> 'ok')",
            ),
            `DROP TABLE ${beforePredictions}`,
            `DROP TABLE ${beforeMatches}`,
            `DROP TABLE ${planTable}`,
            `DROP TABLE ${guard}`,
        );

        try {
            const results = await client.batch(statements, 'write');

            return {
                matched: entries.length,
                updated: results[updateIndex].rowsAffected,
            };
        } catch {
            throw new Error(
                'Unable to confirm match start backfill. Verify target state before retrying.',
            );
        }
    },
});
