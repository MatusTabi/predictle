import { z } from 'zod';
import type {
    AuthConfiguration,
    DatabaseConfiguration,
    Environment,
} from './config.types';

const nonblank = z.string().refine((value) => value.trim().length > 0);

const runtime = z.enum(['development', 'production', 'test']).optional();

const isProductionBuild = (environment: Environment) =>
    environment.NODE_ENV === 'production' &&
    environment.NEXT_PHASE === 'phase-production-build';

const databaseSchema = z
    .object({
        NODE_ENV: runtime,
        NEXT_PHASE: z.string().optional(),
        DATABASE_URL: nonblank,
        DATABASE_AUTH_TOKEN: z.string().optional(),
    })
    .superRefine((environment, context) => {
        const invalid = (field: 'DATABASE_URL' | 'DATABASE_AUTH_TOKEN') => {
            context.addIssue({
                code: 'custom',
                path: [field],
                message: 'Invalid database configuration.',
            });
        };

        const url = environment.DATABASE_URL;
        const token = environment.DATABASE_AUTH_TOKEN;
        const build = isProductionBuild(environment);

        if (url === 'file::memory:') {
            if (!build) {
                invalid('DATABASE_URL');
            }

            if (token) {
                invalid('DATABASE_AUTH_TOKEN');
            }

            return;
        }

        // WHATWG URL normalizes whitespace, controls, slashes, and empty parts
        // that the libSQL URI parser either rejects or interprets differently.
        if (
            !/^(?:file:|(?:libsql|https):\/\/[^/?#\\]+)/i.test(url) ||
            /[\s\p{Cc}\\?#]/u.test(url)
        ) {
            invalid('DATABASE_URL');

            return;
        }

        let parsed: URL;

        try {
            if (/\p{Cc}/u.test(decodeURIComponent(url))) {
                throw new Error('Unsupported URL characters.');
            }

            parsed = new URL(url);
        } catch {
            invalid('DATABASE_URL');

            return;
        }

        if (parsed.protocol === 'file:') {
            let path: string;

            try {
                path = decodeURIComponent(parsed.pathname);
            } catch {
                invalid('DATABASE_URL');

                return;
            }

            if (
                (environment.NODE_ENV === 'production' && !build) ||
                !url.slice('file:'.length).replaceAll('/', '').trim() ||
                parsed.hostname ||
                parsed.search ||
                parsed.hash ||
                path.includes(':memory:')
            ) {
                invalid('DATABASE_URL');
            }

            if (token) {
                invalid('DATABASE_AUTH_TOKEN');
            }

            return;
        }

        if (
            !['libsql:', 'https:'].includes(parsed.protocol) ||
            !parsed.hostname ||
            parsed.username ||
            parsed.password ||
            url.split('/')[2]?.includes('@') ||
            parsed.search ||
            parsed.hash
        ) {
            invalid('DATABASE_URL');
        }

        if (!token?.trim() || token !== token.trim()) {
            invalid('DATABASE_AUTH_TOKEN');
        }
    });

const authSchema = z
    .object({
        NODE_ENV: runtime,
        NEXTAUTH_SECRET: nonblank,
        GOOGLE_CLIENT_ID: nonblank,
        GOOGLE_CLIENT_SECRET: nonblank,
        NEXTAUTH_URL: z.string().optional(),
    })
    .superRefine((environment, context) => {
        if (environment.NEXTAUTH_URL === undefined) {
            return;
        }

        try {
            const url = new URL(environment.NEXTAUTH_URL);

            if (
                !['https:', 'http:'].includes(url.protocol) ||
                (environment.NODE_ENV === 'production' &&
                    url.protocol !== 'https:') ||
                url.username ||
                url.password
            ) {
                throw new Error('Unsupported auth URL.');
            }
        } catch {
            context.addIssue({
                code: 'custom',
                path: ['NEXTAUTH_URL'],
                message: 'Invalid authentication URL.',
            });
        }
    });

const cronSchema = z.object({ CRON_SECRET: z.string().optional() });

const validate = <T>(schema: z.ZodType<T>, environment: Environment): T => {
    const result = schema.safeParse(environment);

    if (!result.success) {
        const fields = [
            ...new Set(result.error.issues.map((issue) => issue.path[0])),
        ].sort();

        throw new Error(`Invalid server configuration: ${fields.join(', ')}.`);
    }

    return result.data;
};

export const parseDatabaseConfiguration = (
    environment: Environment,
): DatabaseConfiguration => {
    const parsed = validate(databaseSchema, environment);

    // Validate the configured target first, then isolate build-time imports from
    // local files. Development and production runtime keep their existing rules.
    if (
        isProductionBuild(parsed) &&
        new URL(parsed.DATABASE_URL).protocol === 'file:'
    ) {
        return { url: 'file::memory:', authToken: undefined };
    }

    return {
        url: parsed.DATABASE_URL,
        authToken: parsed.DATABASE_AUTH_TOKEN || undefined,
    };
};

export const parseAuthConfiguration = (
    environment: Environment,
): AuthConfiguration => {
    const parsed = validate(authSchema, environment);

    return {
        secret: parsed.NEXTAUTH_SECRET,
        googleClientId: parsed.GOOGLE_CLIENT_ID,
        googleClientSecret: parsed.GOOGLE_CLIENT_SECRET,
    };
};

export const parseCronSecret = (
    environment: Environment,
): string | undefined => {
    const { CRON_SECRET: secret } = validate(cronSchema, environment);

    return secret?.trim() ? secret : undefined;
};
