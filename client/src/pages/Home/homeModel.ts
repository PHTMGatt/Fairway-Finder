export interface HomeAction {
  label: string;
  path: string;
}

// One obvious first step: pick a course and play. No account needed. "Start a Round" opens the
// course list already searched around the phone, so a round is two taps from Home.
export const START_ROUND_PATH = '/courses?near=1';
const SIGNED_IN_PRIMARY_ACTIONS: HomeAction[] = [
  { label: 'Start a Round', path: START_ROUND_PATH },
  { label: 'My Rounds', path: '/saved-trips' },
];

const SIGNED_OUT_PRIMARY_ACTIONS: HomeAction[] = [
  { label: 'Start a Round', path: START_ROUND_PATH },
  { label: 'Log In', path: '/login' },
];

const TOOLS: HomeAction[] = [
  { label: 'Course Finder', path: '/courses' },
  { label: 'Route Planner', path: '/routing' },
  { label: 'Weather', path: '/weather' },
];

export const getHomePrimaryActions = (isLoggedIn: boolean): HomeAction[] =>
  (isLoggedIn ? SIGNED_IN_PRIMARY_ACTIONS : SIGNED_OUT_PRIMARY_ACTIONS).map(
    (action) => ({ ...action })
  );

export const getHomeTools = (): HomeAction[] =>
  TOOLS.map((action) => ({ ...action }));
