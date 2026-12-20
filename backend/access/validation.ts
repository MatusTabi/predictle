import { z } from 'zod';

export const identifierMaxLength = 200;

export const identifierSchema = z
    .string()
    .trim()
    .min(1)
    .max(identifierMaxLength);

export const scoreSchema = z.number().int().nonnegative();

export const dateSchema = z.iso.date();

export const formDataSchema = z.instanceof(FormData);

export const timeSchema = z
    .string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/);

export const localDateTimeSchema = z.string().refine((value) => {
    const [date, time, extra] = value.split('T');

    return (
        extra === undefined &&
        dateSchema.safeParse(date).success &&
        timeSchema.safeParse(time).success
    );
}, 'Enter a valid local date and time.');

export const formScoreSchema = z
    .string()
    .trim()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(scoreSchema);

/** Never expose Zod's input-bearing error or underlying database errors. */
export const parseInput = <T>(schema: z.ZodType<T>, input: unknown): T => {
    const result = schema.safeParse(input);

    if (!result.success) {
        throw new Error('Invalid input. Check the required fields and values.');
    }

    return result.data;
};

export const requireUser = async (
    getUserId: () => Promise<string | null>,
): Promise<string> => {
    const userId = await getUserId();

    if (!userId) {
        throw new Error('Sign in to continue.');
    }

    return userId;
};

export const withSafePersistenceErrors = async <T>(
    operation: () => Promise<T>,
): Promise<T> => {
    try {
        return await operation();
    } catch {
        throw new Error('Unable to save changes. Please try again.');
    }
};
