import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { matches, tournamentParticipant } from '../../db/schema';
import { createServerFixture, form } from '../support/server-fixture';

let fixture: Awaited<ReturnType<typeof createServerFixture>>;

beforeEach(async () => {
    fixture = await createServerFixture();
});

afterEach(() => {
    fixture?.close();
});

const addMatch = () =>
    form({
        homeTeam: 'New Home',
        awayTeam: 'New Away',
        startsAt: '2026-07-16T20:00',
    });

const result = (matchId = 'match') =>
    form({ matchId, homeScore: '3', awayScore: '0' });

describe('production server boundary operations through isolated persistence', () => {
    test.each([null, 'bob'])(
        'viewer %s cannot read participant-only cup data or mutate it',
        async (userId) => {
            const viewer = fixture.asUser(userId);
            const before = await fixture.snapshot();

            expect(await viewer.tournaments.canAccessTournament('cup')).toBe(
                false,
            );
            await expect(
                viewer.tournaments.getTournamentParticipants('cup'),
            ).rejects.toThrow();
            await expect(
                viewer.matches.getTournamentMatchesWithPredictions(
                    'cup',
                    '2026-07-15',
                ),
            ).rejects.toThrow();
            await expect(
                viewer.matches.getTournamentMatchesByDate('cup', '2026-07-15'),
            ).rejects.toThrow();
            await expect(
                viewer.matches.getRecentUnendedTournamentMatches('cup'),
            ).rejects.toThrow();
            await expect(
                viewer.matches.getMatchById('match'),
            ).rejects.toThrow();
            await expect(
                viewer.matches.addTournamentMatch('fixture-cup', addMatch()),
            ).rejects.toThrow();
            await expect(
                viewer.matches.endTournamentMatch('fixture-cup', result()),
            ).rejects.toThrow();
            await expect(
                viewer.predictions.submitPrediction({
                    matchId: 'match',
                    homeScore: 1,
                    awayScore: 0,
                }),
            ).rejects.toThrow();
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test('global legacy match reads never bypass membership or expose orphan matches', async () => {
        expect(await fixture.asUser(null).matches.getAllMatches()).toEqual([]);
        expect(
            await fixture.asUser(null).matches.getMatchesByDate('2026-07-15'),
        ).toEqual([]);
        expect(
            (await fixture.asUser('alice').matches.getAllMatches()).map(
                (match) => match.id,
            ),
        ).toEqual(['match']);
        expect(
            (
                await fixture
                    .asUser('bob')
                    .matches.getMatchesByDate('2026-07-15')
            ).map((match) => match.id),
        ).toEqual(['other-match']);
        expect(
            await fixture.asUser('alice').matches.getMatchById('orphan'),
        ).toBeNull();
    });

    test('any participant, not only a creator, can add matches and enter results', async () => {
        const viewer = fixture.asUser('alice');

        await viewer.matches.addTournamentMatch('fixture-cup', addMatch());
        await viewer.matches.endTournamentMatch('fixture-cup', result());

        const rows = await fixture.db
            .select()
            .from(matches)
            .where(eq(matches.tournamentId, 'cup'));

        expect(rows).toHaveLength(2);
        expect(rows.find((match) => match.id === 'match')?.homeScore).toBe(3);
        expect(rows.find((match) => match.id !== 'match')).toMatchObject({
            homeTeam: 'New Home',
            awayTeam: 'New Away',
            date: '2026-07-16',
            time: '20:00:00',
            homeScore: null,
            awayScore: null,
        });
        expect(
            await viewer.tournaments.getTournamentParticipants('cup'),
        ).toHaveLength(1);
    });

    test('result IDs are scoped to the requested tournament even for a member of both', async () => {
        await fixture.db.insert(tournamentParticipant).values({
            id: 'alice-other',
            userId: 'alice',
            tournamentId: 'other',
        });
        const before = await fixture.snapshot();

        await expect(
            fixture
                .asUser('alice')
                .matches.endTournamentMatch(
                    'fixture-cup',
                    result('other-match'),
                ),
        ).rejects.toThrow('not found in this tournament');
        expect(await fixture.snapshot()).toEqual(before);
    });

    test('prediction IDs cannot use membership of another tournament or an orphan match', async () => {
        const before = await fixture.snapshot();

        for (const matchId of ['other-match', 'orphan', 'missing']) {
            await expect(
                fixture.asUser('alice').predictions.submitPrediction({
                    matchId,
                    tournamentId: 'cup',
                    homeScore: 1,
                    awayScore: 0,
                }),
            ).rejects.toThrow();
        }

        expect(await fixture.snapshot()).toEqual(before);
    });

    test('public metadata never returns participant identities/statistics', async () => {
        const anonymous = fixture.asUser(null).tournaments;
        const metadata = await anonymous.getTournamentBySlug('fixture-cup');
        const available = await anonymous.getAvailableTournaments();

        expect(metadata).toMatchObject({ title: 'Fixture Cup', players: 1 });
        expect(Object.keys(metadata ?? {}).sort()).toEqual([
            'category',
            'id',
            'isLive',
            'players',
            'slug',
            'startDate',
            'title',
        ]);
        expect(available).toHaveLength(2);
        expect(await anonymous.getActiveTournaments()).toEqual([]);
        expect(JSON.stringify(available)).not.toContain('Alice');
    });

    test('create requires sign-in, validates input, and does not auto-enroll the creator', async () => {
        const data = form({
            name: 'New Cup',
            category: 'football',
            startDate: '2026-07-16T20:00',
        });
        const before = await fixture.snapshot();

        await expect(
            fixture.asUser(null).tournaments.createTournament(data),
        ).rejects.toThrow('Sign in');
        expect(await fixture.snapshot()).toEqual(before);

        const viewer = fixture.asUser('alice');
        const created = await viewer.tournaments.createTournament(data);

        expect(created.players).toBe(0);
        expect(await viewer.tournaments.canAccessTournament(created.id)).toBe(
            false,
        );
        expect(
            await fixture.db.select().from(tournamentParticipant),
        ).toHaveLength(2);
    });

    test.each(['a'.repeat(200), 'İ'.repeat(200)])(
        'duplicate maximum-length names produce usable bounded slugs %#',
        async (name) => {
            const viewer = fixture.asUser('alice');
            const data = form({
                name,
                category: 'football',
                startDate: '2026-07-16T20:00',
            });
            const first = await viewer.tournaments.createTournament(data);
            const second = await viewer.tournaments.createTournament(data);

            expect(second.slug).not.toBe(first.slug);

            for (const created of [first, second]) {
                expect(created.slug.length).toBeLessThanOrEqual(200);
                expect(
                    (await viewer.tournaments.getTournamentBySlug(created.slug))
                        ?.id,
                ).toBe(created.id);
            }

            await viewer.tournaments.joinTournament(second.id);
            await viewer.matches.addTournamentMatch(second.slug, addMatch());

            expect(
                (await viewer.matches.getAllMatches()).some(
                    (match) => match.homeTeam === 'New Home',
                ),
            ).toBe(true);
        },
    );

    test('joining requires sign-in and an existing ID; current open joining stays idempotent', async () => {
        const before = await fixture.snapshot();

        await expect(
            fixture.asUser(null).tournaments.joinTournament('cup'),
        ).rejects.toThrow('Sign in');
        await expect(
            fixture.asUser('bob').tournaments.joinTournament('missing'),
        ).rejects.toThrow('not found');
        await expect(
            fixture.asUser('bob').tournaments.joinTournament(' '),
        ).rejects.toThrow('Invalid input');
        expect(await fixture.snapshot()).toEqual(before);

        const viewer = fixture.asUser('bob');

        await viewer.tournaments.joinTournament('cup');
        await viewer.tournaments.joinTournament('cup');

        expect(await viewer.tournaments.canAccessTournament('cup')).toBe(true);
        expect(
            await fixture.db
                .select()
                .from(tournamentParticipant)
                .where(eq(tournamentParticipant.userId, 'bob')),
        ).toHaveLength(2);
    });

    test('missing/unscoped participant reads and malformed read inputs are rejected', async () => {
        const viewer = fixture.asUser('alice');

        await expect(
            viewer.tournaments.getTournamentParticipants(''),
        ).rejects.toThrow('Invalid input');
        await expect(
            viewer.matches.getMatchesByDate('2026-02-30'),
        ).rejects.toThrow('Invalid input');
        await expect(viewer.matches.getMatchById(' ')).rejects.toThrow(
            'Invalid input',
        );
        await expect(
            viewer.matches.addTournamentMatch('', addMatch()),
        ).rejects.toThrow('Invalid input');
    });
});

describe('runtime input validation leaves persistence unchanged', () => {
    test.each(['', '-1', '1.5', 'Infinity', 'NaN', '  ', '1e2'])(
        'invalid form result score %s cannot write',
        async (homeScore) => {
            const before = await fixture.snapshot();

            await expect(
                fixture
                    .asUser('alice')
                    .matches.endTournamentMatch(
                        'fixture-cup',
                        form({ matchId: 'match', homeScore, awayScore: '0' }),
                    ),
            ).rejects.toThrow('Invalid input');
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test('missing scores, files, malformed forms and invalid dates cannot write', async () => {
        const viewer = fixture.asUser('alice');
        const before = await fixture.snapshot();

        await expect(
            viewer.matches.endTournamentMatch(
                'fixture-cup',
                form({ matchId: 'match', awayScore: '0' }),
            ),
        ).rejects.toThrow('Invalid input');
        await expect(
            viewer.matches.addTournamentMatch(
                'fixture-cup',
                form({
                    homeTeam: new File(['Home'], 'team.txt'),
                    awayTeam: 'Away',
                    startsAt: '2026-07-16T20:00',
                }),
            ),
        ).rejects.toThrow('Invalid input');
        await expect(
            viewer.matches.addTournamentMatch(
                'fixture-cup',
                form({
                    homeTeam: 'Home',
                    awayTeam: 'Away',
                    startsAt: '2026-02-30T20:00',
                }),
            ),
        ).rejects.toThrow('Invalid input');
        await expect(
            viewer.matches.addTournamentMatch('fixture-cup', {}),
        ).rejects.toThrow('Invalid input');
        await expect(
            viewer.tournaments.createTournament(
                form({
                    name: 'Cup',
                    category: 'football',
                    startDate: 'invalid',
                }),
            ),
        ).rejects.toThrow('Invalid input');
        await expect(viewer.tournaments.createTournament({})).rejects.toThrow(
            'Invalid input',
        );
        expect(await fixture.snapshot()).toEqual(before);
    });

    test.each([-1, 0.5, Infinity, NaN, '1', null, undefined])(
        'invalid prediction score %s cannot write',
        async (homeScore) => {
            const before = await fixture.snapshot();

            await expect(
                fixture.asUser('alice').predictions.submitPrediction({
                    matchId: 'match',
                    homeScore,
                    awayScore: 0,
                }),
            ).rejects.toThrow('Invalid input');
            expect(await fixture.snapshot()).toEqual(before);
        },
    );

    test.each([null, {}, { matchId: ' ', homeScore: 1, awayScore: 0 }])(
        'malformed prediction payload %# cannot write',
        async (payload) => {
            const before = await fixture.snapshot();

            await expect(
                fixture.asUser('alice').predictions.submitPrediction(payload),
            ).rejects.toThrow('Invalid input');
            expect(await fixture.snapshot()).toEqual(before);
        },
    );
});
