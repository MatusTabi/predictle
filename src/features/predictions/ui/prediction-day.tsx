import { getPredictionDayV2 } from '../server';
import { PredictionContent } from './prediction-content';
import type { PredictionDayProps } from '../ui.types';

export const PredictionDay = async ({
    tournamentId,
    tournamentSlug,
    date,
}: PredictionDayProps) => (
    <PredictionContent
        tournamentSlug={tournamentSlug}
        date={date}
        result={await getPredictionDayV2(tournamentId, date)}
    />
);
