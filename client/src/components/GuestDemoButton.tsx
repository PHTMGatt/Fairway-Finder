import { useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import Auth from '../utils/auth';
import { START_GUEST_SESSION } from '../utils/mutations';
import { QUERY_MY_TRIPS } from '../utils/queries';
import { useAuth } from '../pages/Auth/AuthContext';
import {
  GUEST_DEMO_NOTE,
  firstTripId,
  startGuestAndGo,
} from './GuestDemoButton.utils';
import './GuestDemoButton.css';

interface StartGuestSessionData {
  startGuestSession?: {
    token?: string | null;
  } | null;
}

interface GuestDemoButtonProps {
  className?: string;
  destination?: string;
  navigationState?: unknown;
  showNote?: boolean;
  label?: string;
  /** Open the guest's sample round directly instead of the destination. */
  openSampleRound?: boolean;
}

const GuestDemoButton: React.FC<GuestDemoButtonProps> = ({
  className = '',
  destination = '/saved-trips',
  navigationState,
  showNote = true,
  label = 'Continue as Guest',
  openSampleRound = false,
}) => {
  const client = useApolloClient();
  const [startGuestSession, { loading }] = useMutation<StartGuestSessionData>(START_GUEST_SESSION);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { refreshAuth } = useAuth();
  const navigate = useNavigate();

  const handleStartGuest = async () => {
    setErrorMessage(null);
    try {
      await startGuestAndGo(
        {
          startGuestSession,
          login: (token) => Auth.login(token),
          refreshAuth,
          navigate,
          findRound: openSampleRound
            ? async () => {
                await client.clearStore();
                const { data } = await client.query({ query: QUERY_MY_TRIPS, fetchPolicy: 'network-only' });
                return firstTripId(data);
              }
            : undefined,
        },
        destination,
        navigationState
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'Could not start Guest Demo. Please try again.'
      );
    }
  };

  return (
    <div className="guest-demo">
      <button
        type="button"
        className={`guest-demo__button ${className}`.trim()}
        onClick={handleStartGuest}
        disabled={loading}
      >
        {loading ? 'Starting Demo…' : label}
      </button>
      {showNote && <p className="guest-demo__note">{GUEST_DEMO_NOTE}</p>}
      {errorMessage && (
        <p className="guest-demo__error" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
};

export default GuestDemoButton;
