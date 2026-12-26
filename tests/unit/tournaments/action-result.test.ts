import { expect, test } from 'bun:test';
import { unwrapTournamentResultV2 } from '@/features/tournaments/ui/action-result';

test('typed failures reject rather than entering query caches or mutation success callbacks', () => {
    expect(() =>
        unwrapTournamentResultV2({
            ok: false,
            code: 'FORBIDDEN',
            message: 'Join this tournament to access its content.',
        }),
    ).toThrow('Join this tournament');
    expect(
        unwrapTournamentResultV2({ ok: true, data: { success: true } }),
    ).toEqual({ success: true });
});
