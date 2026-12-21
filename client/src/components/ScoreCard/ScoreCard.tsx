// client/src/components/ScoreCard/ScoreCard.tsx
// Phone-first scorecard: hole by hole (default) or the full card. Handicap fills in
// automatically once a player has all 18 holes and the course rating/slope are known.
import React, { FormEvent, useEffect, useState } from 'react';
import Notice from '../ui/Notice';
import { Button, Field, Skeleton } from '../ui/primitives';
import CardView from './CardView';
import { CourseLayout } from './courseLayout';
import HoleView from './HoleView';
import RoundSummary from './RoundSummary';
import { handicapLabel, nextOpenHole, nextPlayerPlaceholder } from './scorecardUtils';
import { useScorecard } from './useScorecard';
import './ScoreCard.css';

export { default as ScoreInput } from './ScoreInput';

interface ScoreCardProps {
  tripId: string;
  /** Tee rating + slope for the trip course, when known: enables the automatic handicap. */
  courseRating?: number | null;
  slope?: number | null;
  /** Par and yardage per hole, when the course directory knows the course. */
  layout?: CourseLayout | null;
}

const ScoreCard: React.FC<ScoreCardProps> = ({ tripId, courseRating, slope, layout = null }) => {
  const { trip, loading, error, players, addingPlayer, saveError, unsyncedScores, add, remove, setScore } =
    useScorecard(tripId, courseRating, slope);

  const [newPlayerName, setNewPlayerName] = useState('');
  const [mode, setMode] = useState<'hole' | 'card' | 'summary'>('hole');
  const [hole, setHole] = useState<number | null>(null);

  // Open on the first hole nobody has scored yet, so reopening mid-round lands in the right place.
  useEffect(() => {
    if (hole === null && trip) setHole(nextOpenHole(trip.players.map((p) => p.score)));
  }, [trip, hole]);

  const handleAddPlayer = async (event: FormEvent) => {
    event.preventDefault();
    const name = newPlayerName.trim();
    if (name && (await add(name))) setNewPlayerName('');
  };

  if (loading && !trip) return <Skeleton label="Loading scorecard" shape={['row', 'card', 'row', 'row']} />;
  if (error || !trip) return <Notice tone="danger">Error loading scorecard.</Notice>;

  return (
    <div className="scorecard">
      <div className="scorecard__modes" role="tablist" aria-label="Scorecard view">
        <button type="button" role="tab" aria-selected={mode === 'hole'} className="scorecard__mode" onClick={() => setMode('hole')}>
          Hole by hole
        </button>
        <button type="button" role="tab" aria-selected={mode === 'card'} className="scorecard__mode" onClick={() => setMode('card')}>
          Full card
        </button>
      </div>

      {saveError && (
        <Notice tone="danger" className="scorecard__alert">
          {saveError}
        </Notice>
      )}

      {unsyncedScores > 0 && (
        <Notice className="scorecard__offline" live="polite">
          {unsyncedScores === 1 ? '1 score is' : `${unsyncedScores} scores are`} saved on this phone and will sync when
          you have signal.
        </Notice>
      )}

      {!players.length && (
        <p className="scorecard__empty">Add who&apos;s playing below, then tap + and − on each hole.</p>
      )}

      {players.length > 0 && mode === 'hole' && (
        <HoleView
          players={players}
          layout={layout}
          hole={hole ?? 1}
          onHole={setHole}
          onScore={(name, h, score) => void setScore(name, h, score)}
          onFinish={() => setMode('summary')}
        />
      )}

      {players.length > 0 && mode === 'summary' && (
        <RoundSummary
          players={players}
          layout={layout}
          courseRating={courseRating}
          slope={slope}
          onBack={() => setMode('hole')}
          onCard={() => setMode('card')}
        />
      )}

      {players.length > 0 && mode === 'card' && (
        <CardView players={players} onScore={setScore} onRemove={(name) => void remove(name)} />
      )}

      {/* One Finish round, under the players. On hole 18 the hole view's own button already says it. */}
      {players.length > 0 && (mode === 'card' || (mode === 'hole' && (hole ?? 1) < 18)) && (
        <Button variant="secondary" block className="scorecard__finish-open" onClick={() => setMode('summary')}>
          Finish round
        </Button>
      )}

      {players.length > 0 && mode !== 'summary' && (
        <ul className="scorecard__summary" aria-label="Totals">
          {players.map((player) => (
            <li key={player.name}>
              <span>{player.name}</span>
              <strong>{player.total ?? 0}</strong>
              <small>{handicapLabel(player, courseRating, slope)}</small>
            </li>
          ))}
        </ul>
      )}

      <form className="scorecard__add-player" onSubmit={(event) => void handleAddPlayer(event)}>
        <Field label="Add a player">
          <input
            type="text"
            placeholder={nextPlayerPlaceholder(players.length)}
            value={newPlayerName}
            onChange={(event) => setNewPlayerName(event.target.value)}
            autoComplete="off"
            autoCapitalize="words"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={40}
          />
        </Field>
        <Button type="submit" disabled={addingPlayer || !newPlayerName.trim()}>
          {addingPlayer ? 'Adding…' : 'Add'}
        </Button>
      </form>
    </div>
  );
};

export default ScoreCard;
