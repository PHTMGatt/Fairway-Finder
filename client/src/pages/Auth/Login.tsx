import React, { useState, ChangeEvent, FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@apollo/client';
import Auth from '../../utils/auth';
import { LOGIN_USER } from '../../utils/mutations';
import GuestDemoButton from '../../components/GuestDemoButton';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import { useAuth } from './AuthContext';
import { getLoginReasonMessage } from './loginReason';
import './Auth.css';

const Login: React.FC = () => {
  const [credentials, setCredentials] = useState({ email: '', password: '' });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const planning = searchParams.get('next') === 'plan-trip';

  const [loginUser, { loading }] = useMutation(LOGIN_USER);
  const { refreshAuth } = useAuth();
  const reasonMessage = getLoginReasonMessage(searchParams.get('reason'));

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setCredentials((prev) => ({ ...prev, [name]: value }));
    setErrorMessage(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const { email, password } = credentials;
    if (!email || !password) {
      setErrorMessage('Email and password are required.');
      return;
    }

    try {
      const { data } = await loginUser({ variables: { email, password } });
      const token = data?.login?.token;
      if (token) {
        Auth.login(token);
        refreshAuth();
      } else {
        setErrorMessage('Invalid credentials.');
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : 'Login failed.';
      setErrorMessage(message);
    }
  };

  if (Auth.loggedIn()) {
    return <Navigate to={planning ? '/plan-trip' : '/saved-trips'} replace />;
  }

  return (
    <div className="auth-page">
      <PageHeader title={planning ? 'Log in to plan your round' : 'Log In'} />
      <Panel as="div" className="auth-card">
        {reasonMessage && (
          <Notice>
            {reasonMessage}
          </Notice>
        )}
        <form className="auth-form" onSubmit={handleSubmit}>
          <Field label="Email" hideLabel>
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={credentials.email}
              onChange={handleChange}
            />
          </Field>
          <Field label="Password" hideLabel>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Password"
              value={credentials.password}
              onChange={handleChange}
            />
          </Field>
          <Button type="submit" block disabled={loading}>
            {loading ? 'Logging in…' : 'Log In'}
          </Button>
        </form>
        {errorMessage && <Notice tone="danger">{errorMessage}</Notice>}
        <p className="auth-note auth-note--row">
          <Button to="/forgot-password" variant="text">Forgot password?</Button>
          <Button to="/signup" variant="text">Create account</Button>
        </p>
        <div className="auth-divider" aria-hidden="true">
          <span>or skip the account</span>
        </div>
        <div className="auth-demo-callout">
          <div>
            <strong>{planning ? 'Try the planner as a guest' : 'Play as a guest'}</strong>
            <span>Private to this phone for 24 hours. No email or password.</span>
          </div>
          {planning ? (
            <GuestDemoButton label="Plan as a guest" destination="/plan-trip" showNote={false} />
          ) : (
            <Button to="/courses" variant="secondary">Start a round</Button>
          )}
        </div>
      </Panel>
    </div>
  );
};

export default Login;
