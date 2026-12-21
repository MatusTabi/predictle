import 'server-only';

import type { NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';

import { db } from '@/db';
import { getAuthConfiguration } from '@/lib/server/config';

const configuration = getAuthConfiguration();

export const authConfig = {
    secret: configuration.secret,
    adapter: DrizzleAdapter(db),
    session: { strategy: 'database' },
    providers: [
        Google({
            clientId: configuration.googleClientId,
            clientSecret: configuration.googleClientSecret,
        }),
    ],
    callbacks: {
        async session({ session, user }) {
            if (session.user) {
                session.user.id = user.id;
            }
            return session;
        },
    },
} satisfies NextAuthConfig;
