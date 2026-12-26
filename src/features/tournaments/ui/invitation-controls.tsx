import { useRef, useState, useSyncExternalStore } from 'react';
import { Copy, RotateCw } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { useToast } from '@/shared/ui/toast';
import { invitationPath } from '../contracts/v3';
import { copyInvitation } from './invitation-sharing';
import type { InvitationControlsProps } from './tournament-ui.types';

// Origin is immutable within this document; a change requires a full navigation.
const subscribeToOrigin = () => () => {};

const browserOrigin = () => window.location.origin;

const serverOrigin = () => '';

export const InvitationControls = ({
    invitation,
    busy,
    onReset,
}: InvitationControlsProps) => {
    const origin = useSyncExternalStore(
        subscribeToOrigin,
        browserOrigin,
        serverOrigin,
    );

    const input = useRef<HTMLInputElement>(null);

    const [copying, setCopying] = useState(false);

    const [manualCopy, setManualCopy] = useState(false);

    const notify = useToast();

    const url = origin
        ? new URL(invitationPath(invitation.token), origin).href
        : '';

    const copy = async () => {
        if (!origin || copying || busy) {
            return;
        }

        setCopying(true);

        try {
            const result = await copyInvitation(
                invitation.token,
                origin,
                (link) => navigator.clipboard.writeText(link),
            );

            setManualCopy(!result.copied);
            notify(
                result.copied
                    ? { title: 'Invitation link copied.' }
                    : {
                          title: 'Copy the link manually.',
                          description:
                              'Clipboard unavailable. Select and copy the invitation link.',
                          variant: 'error',
                      },
            );

            if (!result.copied) {
                input.current?.focus();
                input.current?.select();
            }
        } finally {
            setCopying(false);
        }
    };

    return (
        <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor="invitation-link" className="text-sm font-medium">
                Invitation link
            </label>
            <div className="flex min-w-0 items-center gap-2">
                <input
                    ref={input}
                    id="invitation-link"
                    type="text"
                    readOnly
                    value={url}
                    placeholder="Preparing invitation link…"
                    aria-busy={!origin}
                    aria-describedby="invitation-reset-help invitation-copy-help"
                    onFocus={(event) => event.currentTarget.select()}
                    onClick={(event) => event.currentTarget.select()}
                    className="h-12 min-w-0 flex-1 rounded-lg border border-inverse-on-surface bg-surface px-3 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                />
                <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={!origin || busy || copying}
                    aria-label="Copy link"
                    title="Copy link"
                    onClick={() => {
                        void copy();
                    }}
                    className="size-12"
                >
                    <Copy aria-hidden="true" className="size-5" />
                </Button>
                <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={busy || copying}
                    aria-label="Reset invitation"
                    title="Reset invitation"
                    aria-describedby="invitation-reset-help"
                    onClick={onReset}
                    className="size-12"
                >
                    <RotateCw aria-hidden="true" className="size-5" />
                </Button>
            </div>
        </div>
    );
};
