// client/src/main.tsx

import { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './styles/tokens.css';
import './styles/base.css';
import './components/ui/ui.css';
import { AuthProvider } from './pages/Auth/AuthContext';

import App from './App';
import Home from './pages/Home/Home';
import Signup from './pages/Auth/Signup';
import Login from './pages/Auth/Login';
import ErrorPage from './pages/Error/Error';
import ForgotPassword from './pages/Auth/ForgotPassword';
// Creative-Design-Reviewer looks: every rule hangs off an html[data-cdr-ff-*] switch the reviewer sets.
// Nothing sets them in the app, so the page renders exactly as today.
import './remix/remix.css';

const Dashboard = lazy(() => import('./pages/DashBoard/DashBoard'));
const CourseFinder = lazy(() => import('./pages/Courses/CourseFinder'));
const MapRouting = lazy(() => import('./pages/Routes/MapRouting'));
const PlanTrip = lazy(() => import('./pages/Trips/PlanTrip'));
const SavedTrips = lazy(() => import('./pages/Trips/SavedTrips'));
const TripDetails = lazy(() => import('./pages/Trips/TripDetails'));
const Weather = lazy(() => import('./pages/Weather/Weather'));
const Handicap = lazy(() => import('./pages/Handicap/HandicapTracker'));

const deferred = (element: React.ReactNode) => (
  <Suspense fallback={<p className="app-route-loading">Loading…</p>}>
    {element}
  </Suspense>
);

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Home /> },
      { path: 'login', element: <Login /> },
      { path: 'signup', element: <Signup /> },
      { path: 'forgot-password', element: <ForgotPassword /> },
      { path: 'me', element: deferred(<Dashboard />) },
      { path: 'saved-trips', element: deferred(<SavedTrips />) },
      { path: 'plan-trip', element: deferred(<PlanTrip />) },
      { path: 'courses', element: deferred(<CourseFinder />) },
      { path: 'routing', element: deferred(<MapRouting />) },
      { path: 'weather', element: deferred(<Weather />) },
      { path: 'trip/:tripId', element: deferred(<TripDetails />) },
      { path: 'handicap', element: deferred(<Handicap />) },
      { path: '*', element: <ErrorPage /> },
    ],
  },
]);

ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
).render(
  <AuthProvider>
    <RouterProvider router={router} />
  </AuthProvider>
);
