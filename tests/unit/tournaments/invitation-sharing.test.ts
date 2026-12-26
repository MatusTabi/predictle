import { expect, test } from 'bun:test';
import { copyInvitation } from '@/features/tournaments/ui/invitation-sharing';

test('copying uses the current origin and fixed invitation route', async () => {
    const writes: string[] = [];
    const token = 'a'.repeat(64);
    const result = await copyInvitation(
        token,
        'https://predictle.example.invalid',
        async (value) => {
            writes.push(value);
        },
    );

    expect(result).toEqual({
        copied: true,
        url: `https://predictle.example.invalid/invite/${token}`,
    });
    expect(writes).toEqual([result.url]);
});

test('clipboard failure returns selectable fallback content rather than false success', async () => {
    expect(
        await copyInvitation(
            'a'.repeat(64),
            'https://predictle.example.invalid',
            async () => {
                throw new Error('Unavailable');
            },
        ),
    ).toEqual({
        copied: false,
        url: `https://predictle.example.invalid/invite/${'a'.repeat(64)}`,
    });
});
