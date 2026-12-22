// client/src/pages/Privacy/Privacy.tsx
// What the app stores, who gets to see it and how to remove it. Keep it true: change it together with
// the models (server/src/models) and the services the server calls (server/src/routes).
import React from 'react';
import { Button, PageHeader, Panel } from '../../components/ui/primitives';
import './Privacy.css';

const Privacy: React.FC = () => (
  <div className="privacy">
    <PageHeader title="Privacy" />

    <Panel title="What we store">
      <ul>
        <li>Your name, email and a scrambled form of your password that can&apos;t be turned back.</li>
        <li>Your trips: name, date, courses, and the players, scores and handicaps you type in.</li>
        <li>Nothing else about you. No ads, no trackers, and we don&apos;t sell or share your data.</li>
      </ul>
    </Panel>

    <Panel title="Who can see it">
      <p>Only you, when you&apos;re logged in. Trips have no public links. The people who run Fairway Finder can reach the database to keep it working.</p>
    </Panel>

    <Panel title="Your location">
      <p>
        Only used if you allow it, to find courses near you. It&apos;s rounded to about a kilometer before it leaves
        your phone, and it isn&apos;t saved to your account.
      </p>
    </Panel>

    <Panel title="Services we use">
      <ul>
        <li>Render runs the app and MongoDB Atlas holds the database.</li>
        <li>Google and OpenStreetMap get the places you search for, to find courses and routes. When you open the map, Google also sees your internet address.</li>
        <li>GolfCourseAPI and Open-Meteo get course and city names or a course&apos;s position, for ratings and weather.</li>
        <li>Gmail delivers the codes we email you.</li>
      </ul>
    </Panel>

    <Panel title="How long we keep it">
      <ul>
        <li>Guest rounds: 24 hours, then they&apos;re deleted.</li>
        <li>An account: until you delete it. That removes your trips, scores and login right away.</li>
        <li>Adding someone as a player? Ask them first. You can remove a player at any time.</li>
      </ul>
      <p className="privacy__action">
        <Button to="/me" variant="secondary">Download or delete my data</Button>
      </p>
    </Panel>
  </div>
);

export default Privacy;
