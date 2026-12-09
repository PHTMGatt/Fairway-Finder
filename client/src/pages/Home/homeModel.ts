export interface HomeAction {
  label: string;
  path: string;
}

// One obvious first step: pick a course and play. No account needed.
const SIGNED_IN_PRIMARY_ACTIONS: HomeAction[] = [
  { label: 'Start a Round', path: '/courses' },
  { label: 'My Rounds', path: '/saved-trips' },
];

const SIGNED_OUT_PRIMARY_ACTIONS: HomeAction[] = [
  { label: 'Start a Round', path: '/courses' },
  { label: 'Log In', path: '/login' },
];

interface HomeTool extends HomeAction {
  description: string;
}

const TOOLS: HomeTool[] = [
  { label: 'Plan Ahead', path: '/plan-trip', description: 'Choose a course and set a date.' },
  { label: 'Route Planner', path: '/routing', description: 'Get directions to the course.' },
  { label: 'Weather', path: '/weather', description: 'Check the forecast before you play.' },
];

export const getHomePrimaryActions = (isLoggedIn: boolean): HomeAction[] =>
  (isLoggedIn ? SIGNED_IN_PRIMARY_ACTIONS : SIGNED_OUT_PRIMARY_ACTIONS).map(
    (action) => ({ ...action })
  );

export const getHomeTools = (): HomeTool[] =>
  TOOLS.map((action) => ({ ...action }));
