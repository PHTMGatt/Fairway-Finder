import React, { useState, ChangeEvent, FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client';
import Auth from '../../utils/auth';
import { ADD_PROFILE } from '../../utils/mutations';
import { QUERY_AUTH_OPTIONS } from '../../utils/queries';
import Notice from '../../components/ui/Notice';
import { Button, Field, PageHeader, Panel } from '../../components/ui/primitives';
import EmailSignup from './EmailSignup';
import { useAuth } from './AuthContext';
import './Auth.css';

// Note; Mirrors the server rule for new passwords
const PASSWORD_MIN_LENGTH = 8;

const Signup: React.FC = () => {
  // Note; Invite links look like /signup?invite=CODE, so prefill the code from the URL
  const [searchParams] = useSearchParams();

  // Note; Track name/email/password/invite code and potential error
  const [formValues, setFormValues] = useState({
    name: '',
    email: '',
    password: '',
    inviteCode: searchParams.get('invite')?.trim() ?? '',
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { data: authOptions } = useQuery(QUERY_AUTH_OPTIONS);
  const emailCodes = Boolean(authOptions?.authOptions?.emailCodes);
  const navigate = useNavigate();
  // Asked once: after signing up, the form that did it picks the page.
  const [alreadyIn] = useState(Auth.loggedIn);
  const [useInvite, setUseInvite] = useState(Boolean(searchParams.get('invite')));

  // Note; Apollo mutation for creating a new profile
  const [addProfile, { loading }] = useMutation(ADD_PROFILE);

  // Note; Refresh auth context after signup
  const { refreshAuth } = useAuth();

  // Note; Handle changes in any of the input fields
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));
    setErrorMessage(null);
  };

  // Note; Submit the signup mutation
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const { name, email, password, inviteCode } = formValues;
    if (!name || !email || !password || !inviteCode.trim()) {
      setErrorMessage('All fields are required.');
      return;
    }
    if (password.length < PASSWORD_MIN_LENGTH) {
      setErrorMessage(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }

    try {
      const { data } = await addProfile({
        variables: { input: { ...formValues, inviteCode: inviteCode.trim() } },
      });
      if (Auth.login(data?.addProfile)) {
        refreshAuth();       // Note; Update context to logged-in
        navigate('/saved-trips', { replace: true });
      } else {
        setErrorMessage('Signup failed.');
      }
    } catch (err: any) {
      const message =
        err?.graphQLErrors?.[0]?.message || err.message || 'Signup failed.';
      setErrorMessage(message);
    }
  };

  // Note; Redirect if already authenticated
  if (alreadyIn) {
    return <Navigate to="/saved-trips" replace />;
  }

  return (
    <div className="auth-page">
      <PageHeader title="Create account" />
      <Panel as="div" className="auth-card">
        {emailCodes && !useInvite ? (
          <>
            <p className="auth-note">Keep your rounds forever. We&apos;ll email you a code to confirm it&apos;s you.</p>
            <EmailSignup />
            <p className="auth-note">
              <Button variant="text" onClick={() => setUseInvite(true)}>
                Have an invite code?
              </Button>
            </p>
          </>
        ) : (
        <>
        <p className="auth-note">
          {emailCodes ? 'Sign up with the code from your invite.' : 'Fairway Finder accounts are invite-only. Enter the code from your invite.'}
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <Field label="Invite code" hideLabel>
            <input
              name="inviteCode"
              placeholder="Invite code"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={formValues.inviteCode}
              onChange={handleChange}
            />
          </Field>
          <Field label="Username" hideLabel>
            <input
              name="name"
              placeholder="Username"
              autoComplete="username"
              autoCapitalize="none"
              value={formValues.name}
              onChange={handleChange}
            />
          </Field>
          <Field label="Email" hideLabel>
            <input
              name="email"
              type="email"
              placeholder="Email"
              autoComplete="email"
              value={formValues.email}
              onChange={handleChange}
            />
          </Field>
          <Field label="Password" hideLabel>
            <input
              name="password"
              type="password"
              placeholder={`Password (${PASSWORD_MIN_LENGTH}+ characters)`}
              autoComplete="new-password"
              value={formValues.password}
              onChange={handleChange}
            />
          </Field>
          <Button type="submit" block disabled={loading}>
            {loading ? 'Creating…' : 'Create account'}
          </Button>
        </form>
        {errorMessage && (
          <Notice tone="danger">{errorMessage}</Notice>
        )}
        </>
        )}
        <p className="auth-note">
          Already have an account? <Button to="/login" variant="text">Log in</Button>
        </p>
        <p className="auth-note">
          What we store and why: <Button to="/privacy" variant="text">Privacy</Button>
        </p>
      </Panel>
    </div>
  );
};

export default Signup;
