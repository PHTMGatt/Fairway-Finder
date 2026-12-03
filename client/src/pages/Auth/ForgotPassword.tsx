// client/src/pages/Auth/ForgotPassword.tsx
// Email → 6-digit code + new password → logged in.
import React, { FormEvent, useState } from 'react';
import { useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import Auth from '../../utils/auth';
import { REQUEST_PASSWORD_RESET, RESET_PASSWORD } from '../../utils/mutations';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import { useAuth } from './AuthContext';
import { cleanCode, errorText } from './authCodeUtils';
import './Auth.css';

const PASSWORD_MIN_LENGTH = 8;

const ForgotPassword: React.FC = () => {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [requestReset, { loading: sending }] = useMutation(REQUEST_PASSWORD_RESET);
  const [resetPassword, { loading: saving }] = useMutation(RESET_PASSWORD);
  const { refreshAuth } = useAuth();
  const navigate = useNavigate();

  const sendCode = async (event?: FormEvent) => {
    event?.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Enter the email you signed up with.');
      return;
    }
    try {
      await requestReset({ variables: { email: email.trim() } });
      setStep('code');
    } catch (err: unknown) {
      setError(errorText(err, 'Could not send the code. Try again.'));
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (code.length !== 6) {
      setError('Enter all 6 digits.');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`New password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    try {
      const { data } = await resetPassword({ variables: { email: email.trim(), code, password } });
      const token = data?.resetPassword?.token;
      if (!token) throw new Error('Could not reset the password.');
      Auth.login(token);
      refreshAuth();
      navigate('/me', { replace: true });
    } catch (err: unknown) {
      setError(errorText(err, 'Could not reset the password.'));
    }
  };

  return (
    <main className="auth-page">
      <PageHeader title="Reset password" />
      <Panel as="div" className="auth-card">
        {step === 'email' ? (
          <form className="auth-form" onSubmit={sendCode}>
            <p className="auth-note">We&apos;ll email you a 6-digit code.</p>
            <Field label="Email" hideLabel>
              <input
                type="email"
                placeholder="Email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Button type="submit" block disabled={sending}>
              {sending ? 'Sending…' : 'Email me a code'}
            </Button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <Notice>
              If {email.trim()} has an account, a code is on its way. Check spam too.
            </Notice>
            <Field label="6-digit code" hideLabel>
              <input
                className="auth-input--code"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(cleanCode(e.target.value))}
                autoFocus
              />
            </Field>
            <Field label="New password" hideLabel>
              <input
                type="password"
                placeholder={`New password (${PASSWORD_MIN_LENGTH}+ characters)`}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" block disabled={saving}>
              {saving ? 'Saving…' : 'Set new password'}
            </Button>
            <p className="auth-note">
              <Button variant="text" onClick={() => void sendCode()} disabled={sending}>
                Send a new code
              </Button>
            </p>
          </form>
        )}
        {error && (
          <Notice tone="danger">
            {error}
          </Notice>
        )}
        <p className="auth-note">
          Remembered it? <Button to="/login" variant="text">Log in</Button>
        </p>
      </Panel>
    </main>
  );
};

export default ForgotPassword;
