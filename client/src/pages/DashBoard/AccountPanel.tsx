// client/src/pages/DashBoard/AccountPanel.tsx
// "Your account": password, other devices, a copy of your data, and deleting it all.
import React, { FormEvent, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client';
import { useNavigate } from 'react-router-dom';
import Notice from '../../components/ui/Notice';
import { Button, Field, ListRow, Panel, Sheet } from '../../components/ui/primitives';
import Auth from '../../utils/auth';
import { CHANGE_PASSWORD, DELETE_ACCOUNT, SIGN_OUT_EVERYWHERE } from '../../utils/mutations';
import { QUERY_MY_DATA } from '../../utils/queries';
import { useAuth } from '../Auth/AuthContext';
import { errorText } from '../Auth/authCodeUtils';
import { saveMyData } from './saveMyData';

type Dialog = 'password' | 'delete' | null;

const AccountPanel: React.FC = () => {
  const isGuest = Auth.getSessionInfo()?.isGuest ?? false;
  const client = useApolloClient();
  const navigate = useNavigate();
  const { refreshAuth, logoutUser } = useAuth();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [changePassword, { loading: changing }] = useMutation(CHANGE_PASSWORD);
  const [signOutEverywhere] = useMutation(SIGN_OUT_EVERYWHERE);
  const [deleteAccount, { loading: deleting }] = useMutation(DELETE_ACCOUNT);

  const open = (which: Dialog) => {
    setCurrent('');
    setNext('');
    setError(null);
    setDone(null);
    setDialog(which);
  };

  /** Runs one action and shows how it went, in the dialog or above the list. */
  const run = async (action: () => Promise<string | void>, failed: string) => {
    setError(null);
    setDone(null);
    try {
      const message = await action();
      if (message) setDone(message);
    } catch (err: unknown) {
      setError(errorText(err, failed));
    }
  };

  const submitPassword = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { data } = await changePassword({ variables: { currentPassword: current, password: next } });
      if (!Auth.login(data?.changePassword)) throw new Error('Could not change the password.');
      refreshAuth();
      setDialog(null);
      return 'Password changed. Your other devices are signed out.';
    }, 'Could not change the password.');
  };

  const signOutOthers = () =>
    run(async () => {
      const { data } = await signOutEverywhere();
      if (!Auth.login(data?.signOutEverywhere)) throw new Error('Could not sign out the other devices.');
      refreshAuth();
      return 'Your other devices are signed out.';
    }, 'Could not sign out the other devices.');

  const download = () =>
    run(async () => {
      const { data } = await client.query({ query: QUERY_MY_DATA, fetchPolicy: 'no-cache' });
      saveMyData(data?.me);
      return 'Your data is in your downloads.';
    }, 'Could not get your data. Try again.');

  const submitDelete = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await deleteAccount({ variables: { password: isGuest ? null : current } });
      Auth.forgetRounds();
      logoutUser();
      await client.clearStore();
      navigate('/', { replace: true });
    }, 'Could not delete the account. Try again.');
  };

  const problem = error && <Notice tone="danger">{error}</Notice>;

  return (
    <Panel title="Your account" className="account-panel">
      {done && <Notice>{done}</Notice>}
      {!dialog && problem}
      {!isGuest && <ListRow title="Change password" onClick={() => open('password')} />}
      {!isGuest && <ListRow title="Sign out other devices" chevron={false} onClick={() => void signOutOthers()} />}
      <ListRow title="Download my data" chevron={false} onClick={() => void download()} />
      <ListRow title="Privacy" to="/privacy" />
      <ListRow title={isGuest ? 'Delete my guest data now' : 'Delete account'} onClick={() => open('delete')} />

      <Sheet open={dialog === 'password'} onClose={() => setDialog(null)} title="Change password">
        <form className="account-panel__form" onSubmit={submitPassword}>
          <Field label="Current password">
            <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password" hint="8 characters or more. Your other devices will be signed out.">
            <input type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          {problem}
          <Button type="submit" block disabled={changing}>{changing ? 'Saving…' : 'Change password'}</Button>
        </form>
      </Sheet>

      <Sheet open={dialog === 'delete'} onClose={() => setDialog(null)} title={isGuest ? 'Delete guest data' : 'Delete account'}>
        <form className="account-panel__form" onSubmit={submitDelete}>
          <p>
            This deletes {isGuest ? 'your guest rounds' : 'your account, trips, rounds'}, players and scores right away.
            It can&apos;t be undone.
          </p>
          {!isGuest && (
            <Field label="Your password">
              <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
          )}
          {problem}
          <Button type="submit" variant="danger" block disabled={deleting}>{deleting ? 'Deleting…' : 'Delete everything'}</Button>
        </form>
      </Sheet>
    </Panel>
  );
};

export default AccountPanel;
