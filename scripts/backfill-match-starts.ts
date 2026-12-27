import {
    BackfillCommandError,
    runBackfillCommand,
} from '@/features/matches/maintenance';

try {
    console.log(
        await runBackfillCommand(process.argv.slice(2), {
            BACKFILL_DATABASE_AUTH_TOKEN:
                process.env.BACKFILL_DATABASE_AUTH_TOKEN,
        }),
    );
} catch (error) {
    // Only maintenance-boundary messages are safe; never print driver errors/stacks.
    console.error(
        error instanceof BackfillCommandError
            ? error.message
            : 'Backfill failed. Verify target state before retrying; no driver details are printed.',
    );
    process.exitCode = 1;
}
