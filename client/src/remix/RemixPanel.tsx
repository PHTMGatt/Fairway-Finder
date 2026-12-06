import { useEffect, useState } from 'react';
import { REMIX_ELEMENTS, RemixState, applyRemix, readRemix } from './remixState';
import './remix.css';

/** Sample-branch review panel: one switch per new element. */
export default function RemixPanel() {
  const [state, setState] = useState<RemixState>(() => readRemix());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    applyRemix(state);
  }, [state]);

  const onCount = REMIX_ELEMENTS.filter((element) => state[element.id]).length;
  const setAll = (value: boolean) =>
    setState(Object.fromEntries(REMIX_ELEMENTS.map((element) => [element.id, value])) as RemixState);

  return (
    <div className="remix-panel" data-open={open || undefined}>
      {open && (
        <div className="remix-sheet" id="remix-sheet" role="group" aria-label="New look, element by element">
          <p className="remix-sheet-title">New look: switch each part</p>
          {REMIX_ELEMENTS.map((element) => (
            <label key={element.id} className="remix-row">
              <input
                type="checkbox"
                role="switch"
                checked={state[element.id]}
                onChange={(event) => setState((previous) => ({ ...previous, [element.id]: event.target.checked }))}
              />
              <span className="remix-row-text">
                <span className="remix-row-name">{element.name}</span>
                <span className="remix-row-detail">{element.detail}</span>
              </span>
            </label>
          ))}
          <div className="remix-sheet-actions">
            <button type="button" onClick={() => setAll(true)}>All new</button>
            <button type="button" onClick={() => setAll(false)}>All current</button>
          </div>
        </div>
      )}
      <button
        type="button"
        className="remix-toggle"
        aria-expanded={open}
        aria-controls="remix-sheet"
        onClick={() => setOpen((value) => !value)}
      >
        New look {onCount}/{REMIX_ELEMENTS.length}
      </button>
    </div>
  );
}
