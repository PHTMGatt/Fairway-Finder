// client/src/pages/Handicap/HandicapHelp.tsx
// Short, plain "How this works" for golfers who have never worked out a handicap.
import React from 'react';

const HandicapHelp: React.FC = () => (
  <details className="handicap-help">
    <summary className="handicap-help__summary">How this works</summary>
    <div className="handicap-help__body">
      <dl className="handicap-help__terms">
        <div>
          <dt>Gross score</dt>
          <dd>Your total strokes for 18 holes, before any handicap.</dd>
        </div>
        <div>
          <dt>Course rating</dt>
          <dd>What a scratch golfer is expected to shoot from your tee, e.g. 70.4.</dd>
        </div>
        <div>
          <dt>Slope</dt>
          <dd>How much harder the course plays for everyone else, 55 to 155. 113 is average.</dd>
        </div>
      </dl>
      <p>
        <strong>Where to find them:</strong> on the scorecard, in the row for the tees you played (often printed as
        &ldquo;70.4 / 125&rdquo;). Pick your tee above and they fill in for you.
      </p>
      <p className="handicap-help__formula">
        <strong>The math:</strong> (gross score &minus; course rating) &times; 113 &divide; slope
      </p>
      <p>
        One round gives a single score. An official Handicap Index averages your best 8 of your last 20 rounds,
        so treat this as an estimate until you have logged several.
      </p>
    </div>
  </details>
);

export default HandicapHelp;
