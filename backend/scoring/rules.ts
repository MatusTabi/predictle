import type { ParticipantStats, Score } from './scoring.types';

const getMatchResult = ({ homeScore, awayScore }: Score) => {
    if (homeScore > awayScore) {
        return 'home';
    }

    if (homeScore < awayScore) {
        return 'away';
    }

    return 'draw';
};

/** Exact-score and correct-outcome awards never stack. */
export const calculatePredictionAward = (
    prediction: Score,
    result: Score,
): ParticipantStats => {
    if (
        prediction.homeScore === result.homeScore &&
        prediction.awayScore === result.awayScore
    ) {
        return { correctScores: 1, correctWinners: 0, points: 3 };
    }

    if (getMatchResult(prediction) === getMatchResult(result)) {
        return { correctScores: 0, correctWinners: 1, points: 1 };
    }

    return { correctScores: 0, correctWinners: 0, points: 0 };
};
