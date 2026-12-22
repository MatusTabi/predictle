import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import {
    formatTournamentStart,
    getTournamentStartStatus,
} from '@/features/tournaments/tournament.rules';

test('a local tournament starts exactly at its Bratislava wall-clock boundary', () => {
    expect(
        getTournamentStartStatus(
            '2026-07-15T20:00',
            new Date('2026-07-15T17:59:59.999Z'),
        ),
    ).toBe('upcoming');
    expect(
        getTournamentStartStatus(
            '2026-07-15T20:00',
            new Date('2026-07-15T18:00:00Z'),
        ),
    ).toBe('started');
    expect(formatTournamentStart('2026-07-15T20:00')).toBe(
        '15 Jul 2026, 20:00 (Europe/Bratislava)',
    );
});

test.each([
    [
        '2026-01-15T20:00',
        '2026-01-15T19:00:00Z',
        '15 Jan 2026, 20:00 (Europe/Bratislava)',
    ],
    [
        '2026-07-15',
        '2026-07-14T22:00:00Z',
        '15 Jul 2026, 00:00 (Europe/Bratislava)',
    ],
    [
        '2026-07-15T18:00:00Z',
        '2026-07-15T18:00:00Z',
        '15 Jul 2026, 20:00 (Europe/Bratislava)',
    ],
    [
        '2026-01-15T18:00:00-01:00',
        '2026-01-15T19:00:00Z',
        '15 Jan 2026, 20:00 (Europe/Bratislava)',
    ],
])(
    'start %s handles date-only, winter/summer and explicit offsets',
    (value, instant, label) => {
        const now = new Date(instant);

        expect(
            getTournamentStartStatus(value, new Date(now.getTime() - 1)),
        ).toBe('upcoming');
        expect(getTournamentStartStatus(value, now)).toBe('started');
        expect(
            getTournamentStartStatus(value, new Date(now.getTime() + 1)),
        ).toBe('started');
        expect(formatTournamentStart(value)).toBe(label);
    },
);

test.each([
    'invalid',
    '',
    '2026-02-30',
    '2026-02-30T20:00',
    '2026-07-15T25:00',
    '2026-07-15T18:00:00+99:99',
])('invalid historical start %s is neutral', (value) => {
    expect(
        getTournamentStartStatus(value, new Date('2026-07-15T18:00:00Z')),
    ).toBe('invalid');
    expect(formatTournamentStart(value)).toBe('Start date unavailable');
});

test('invalid current clock never claims a tournament has started', () => {
    expect(getTournamentStartStatus('2026-07-15T20:00', new Date(NaN))).toBe(
        'invalid',
    );
});

test.each(['UTC', 'America/Los_Angeles', 'Asia/Tokyo'])(
    'host timezone %s cannot alter Bratislava presentation',
    (timeZone) => {
        const path = resolve(
            import.meta.dir,
            '../../../src/features/tournaments/tournament.rules.ts',
        );
        const child = Bun.spawnSync(
            [
                process.execPath,
                '--no-env-file',
                '-e',
                `
        import { formatTournamentStart, getTournamentStartStatus } from ${JSON.stringify(path)};
        console.log(JSON.stringify([
            formatTournamentStart('2026-07-15T20:00'),
            getTournamentStartStatus('2026-07-15T20:00', new Date('2026-07-15T18:00:00Z')),
        ]));
    `,
            ],
            {
                env: { PATH: process.env.PATH, NODE_ENV: 'test', TZ: timeZone },
                stdout: 'pipe',
                stderr: 'pipe',
            },
        );

        expect(child.exitCode).toBe(0);
        expect(JSON.parse(child.stdout.toString())).toEqual([
            '15 Jul 2026, 20:00 (Europe/Bratislava)',
            'started',
        ]);
    },
);
