import type { PropsWithChildren } from 'react';
import type { Session } from 'next-auth';

export type ProvidersProps = PropsWithChildren<{
    session: Session | null;
}>;
