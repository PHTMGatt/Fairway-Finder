// client/src/components/ScoreCard/RoundSummary.tsx
// "Finish round": who won, each player's score against par, and how the holes went.
import React from 'react';
import { Button } from '../ui/primitives';
import { CourseLayout, formatToPar, playerRoundSummary, rankRound } from './courseLayout';
import { handicapLabel } from './scorecardUtils';
import { PlayerSubdoc } from './useScorecard';

interface RoundSummaryProps {
  players: PlayerSubdoc[];
  layout: CourseLayout | null;
  courseRating?: number | null;
  slope?: number | null;
  onBack: () => void;
  onCard: () => void;
}

const RoundSummary: React.FC<RoundSummaryProps> = ({ players, layout, courseRating, slope, onBack, onCard }) => {
  const ranked = rankRound(players.map((player) => playerRoundSummary(player, layout)));
  const unfinished = ranked.filter((p) => p.played < 18).length;

  return (
    <section className="scorecard__finish" aria-labelledby="round-summary-title">
      <h3 id="round-summary-title" className="scorecard__finish-title">
        Round summary
      </h3>
      {unfinished > 0 && (
        <p className="scorecard__finish-note">
          {unfinished === 1 ? '1 player has' : `${unfinished} players have`} holes left to score.
        </p>
      )}

      <ol className="scorecard__finish-list">
        {ranked.map((summary, index) => {
          const player = players.find((p) => p.name === summary.name);
          return (
            <li key={summary.name} className={`scorecard__finish-row${index === 0 ? ' is-leader' : ''}`}>
              <span className="scorecard__finish-rank" aria-hidden="true">
                {index + 1}
              </span>
              <div className="scorecard__finish-who">
                <strong>{summary.name}</strong>
                <span>
                  {summary.played === 18 ? 'All 18 holes' : `Thru ${summary.played}`}
                  {player ? ` · ${handicapLabel(player, courseRating, slope)}` : ''}
                </span>
                {summary.tally && (
                  <span>
                    {summary.tally.under} under par · {summary.tally.par} par · {summary.tally.bogey} bogey ·{' '}
                    {summary.tally.worse} worse
                  </span>
                )}
              </div>
              <div className="scorecard__finish-score">
                <strong>{summary.total}</strong>
                {summary.toPar !== null && <span>{formatToPar(summary.toPar)}</span>}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="scorecard__finish-actions">
        <Button variant="secondary" onClick={onBack}>
          Back to the holes
        </Button>
        <Button variant="secondary" onClick={onCard}>
          Full card
        </Button>
      </div>
    </section>
  );
};

export default RoundSummary;
