import React, { useState, ChangeEvent, FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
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

  const [loginUser, { loading }] = useMutation(LOGIN_USER);
  const { refreshAuth } = useAuth();
  const navigate = useNavigate();
  // Asked once: after a sign-in here, whatever signed in (this form or the Guest button) picks the page.
  const [alreadyIn] = useState(Auth.loggedIn);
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
      if (Auth.login(data?.login)) {
        refreshAuth();
        navigate('/saved-trips', { replace: true });
      } else {
        setErrorMessage('Invalid credentials.');
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error && error.message ? error.message : 'Login failed.';
      setErrorMessage(message);
    }
  };

  if (alreadyIn) {
    return <Navigate to="/saved-trips" replace />;
  }

  return (
    <div className="auth-page">
      <PageHeader title="Log In" />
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
          <span>or</span>
        </div>
        <GuestDemoButton
          className="ff-btn ff-btn--secondary ff-btn--block"
          destination="/courses"
          label="Guest"
          showNote={false}
        />
      </Panel>
    </div>
  );
};

export default Login;
