import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';
import type { CalendarNavigatorProps } from './calendar-navigator.types';

const formatter = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

/** Date-only navigation: these UTC dates are calendar carriers, not match starts. */
export const CalendarNavigator = ({
    value,
    onChange,
}: CalendarNavigatorProps) => {
    const date = new Date(`${value}T00:00:00Z`);
    const changeDate = (days: number) => {
        onChange(
            new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
                .toISOString()
                .slice(0, 10),
        );
    };

    return (
        <div className="mb-4 flex items-center gap-4">
            <Button
                type="button"
                aria-label="Previous day"
                onClick={() => changeDate(-1)}
                className="min-h-12 min-w-12 bg-tertiary-container text-on-tertiary-container"
            >
                <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="text-lg">{formatter.format(date)}</span>
            <Button
                type="button"
                aria-label="Next day"
                onClick={() => changeDate(1)}
                className="min-h-12 min-w-12 bg-tertiary-container text-on-tertiary-container"
            >
                <ChevronRight aria-hidden="true" />
            </Button>
        </div>
    );
};
