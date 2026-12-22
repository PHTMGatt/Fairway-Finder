// client/src/components/ScoreCard/HoleView.tsx
// Phone-first view: one hole at a time with big − / + steppers.
import React, { useEffect, useRef } from 'react';
import { Button } from '../ui/primitives';
import { CourseLayout, holeLine } from './courseLayout';
import { HOLES, holeAfterSwipe, holesPlayed, stepScore } from './scorecardUtils';
import { PlayerSubdoc } from './useScorecard';

interface HoleViewProps {
  players: PlayerSubdoc[];
  layout?: CourseLayout | null;
  hole: number;
  onHole: (hole: number) => void;
  onScore: (player: string, hole: number, score: number) => void;
  onFinish: () => void;
}

const HoleView: React.FC<HoleViewProps> = ({ players, layout = null, hole, onHole, onScore, onFinish }) => {
  const holeInfo = holeLine(layout?.holes[hole - 1]);
  const dotsRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // One-handed on the course: swipe the hole card left or right to change hole. Swipes that start
  // on a button or the hole row are left to them.
  const onTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    touchStart.current =
      e.touches.length === 1 && !target.closest('button, input, .scorecard__dots')
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const next = holeAfterSwipe(hole, t.clientX - start.x, t.clientY - start.y);
    if (next !== null) onHole(next);
  };

  // On phones the hole row scrolls sideways: keep the current hole in view. Only the row scrolls
  // (never the page), and nothing moves when the row already fits.
  useEffect(() => {
    const row = dotsRef.current;
    const dot = row?.querySelector<HTMLElement>('.is-current');
    if (!row || !dot || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: dot.offsetLeft - (row.clientWidth - dot.offsetWidth) / 2 });
  }, [hole]);

  return (
    <div className="scorecard__hole" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="scorecard__hole-head">
        <button
          type="button"
          className="scorecard__arrow"
          onClick={() => onHole(Math.max(1, hole - 1))}
          disabled={hole <= 1}
          aria-label="Previous hole"
        >
          ‹
        </button>
        <div className="scorecard__hole-title">
          <span>Hole</span>
          <strong>{hole}</strong>
          <span>of 18</span>
        </div>
        <button
          type="button"
          className="scorecard__arrow"
          onClick={() => onHole(Math.min(18, hole + 1))}
          disabled={hole >= 18}
          aria-label="Next hole"
        >
          ›
        </button>
      </div>

      {holeInfo && <p className="scorecard__hole-info">{holeInfo}</p>}

      <div className="scorecard__dots" aria-label="Jump to hole" ref={dotsRef}>
        {HOLES.map((h) => {
          const done = players.every((p) => (p.score?.[`H${h}`] ?? 0) > 0);
          return (
            <button
              key={h}
              type="button"
              className={`scorecard__dot${h === hole ? ' is-current' : ''}${done ? ' is-done' : ''}`}
              onClick={() => onHole(h)}
              aria-label={`Hole ${h}${done ? ', scored' : ''}`}
              aria-current={h === hole ? 'step' : undefined}
            >
              {h}
            </button>
          );
        })}
      </div>

      <ul className="scorecard__players">
        {players.map((player) => {
          const value = player.score?.[`H${hole}`] ?? 0;
          const played = holesPlayed(player.score);
          return (
            <li key={player.name} className="scorecard__player">
              <div className="scorecard__who">
                <strong>{player.name}</strong>
                <span>
                  {player.total ?? 0} total{played ? ` · thru ${played}` : ''}
                </span>
              </div>
              <div className="scorecard__stepper">
                <button
                  type="button"
                  className="scorecard__step"
                  onClick={() => onScore(player.name, hole, stepScore(value, -1))}
                  disabled={value === 0}
                  aria-label={`${player.name}: one less on hole ${hole}`}
                >
                  −
                </button>
                <output className={`scorecard__value${value ? '' : ' is-empty'}`} aria-live="polite">
                  {value || '–'}
                </output>
                <button
                  type="button"
                  className="scorecard__step scorecard__step--plus"
                  onClick={() => onScore(player.name, hole, stepScore(value, 1))}
                  aria-label={`${player.name}: one more on hole ${hole}`}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <Button variant="secondary" block onClick={() => (hole < 18 ? onHole(hole + 1) : onFinish())}>
        {hole < 18 ? `Next hole → ${hole + 1}` : 'Finish round'}
      </Button>
      <p className="scorecard__hint">First tap of + sets 4. Scores save instantly.</p>
    </div>
  );
};

export default HoleView;
