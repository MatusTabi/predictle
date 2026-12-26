'use client';

import { useState } from 'react';
import type { PropsWithChildren } from 'react';
import { ThemeProvider } from './theme-provider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, useSession } from 'next-auth/react';
import type { ProvidersProps } from './providers.types';
import { Button } from './ui/button';
import { ToastProvider } from '@/shared/ui/toast';

const QueryScope = ({ children }: PropsWithChildren) => {
    const [queryClient] = useState(() => new QueryClient());

    return (
        <QueryClientProvider client={queryClient}>
            <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
    );
};

const SessionScope = ({ children, session }: ProvidersProps) => {
    const { data: current, status } = useSession();
    const viewerId = current?.user?.id ?? null;
    const serverViewerId = session?.user?.id ?? null;

    if (status === 'loading') {
        return <p role="status">Loading session…</p>;
    }

    if (viewerId !== serverViewerId) {
        return (
            <section className="p-8" aria-live="polite">
                <p>Your session changed. Reload to continue safely.</p>
                <Button onClick={() => window.location.reload()}>Reload</Button>
            </section>
        );
    }

    return (
        <QueryScope key={viewerId === null ? 'anonymous' : `user:${viewerId}`}>
            {children}
        </QueryScope>
    );
};

const Providers = ({ children, session }: ProvidersProps) => (
    <SessionProvider session={session}>
        <SessionScope session={session}>
            <ThemeProvider
                attribute="class"
                defaultTheme="system"
                enableSystem
                disableTransitionOnChange
            >
                {children}
            </ThemeProvider>
        </SessionScope>
    </SessionProvider>
);

export default Providers;
