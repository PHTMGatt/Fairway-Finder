// client/src/App.tsx

import React, { useEffect, useMemo } from 'react';
import './App.css';
import {
  ApolloClient,
  InMemoryCache,
  ApolloProvider,
  createHttpLink,
  from,
  NormalizedCacheObject,
} from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { onError } from '@apollo/client/link/error';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header/Header';
import Footer from './components/Footer/Footer';
import Auth from './utils/auth';
import { useAuth } from './pages/Auth/AuthContext';
import { pageTitle } from './utils/pageTitle';
import { createPlainErrorsLink } from './utils/plainErrors';
import { createTripCopyLink } from './utils/tripCopy';

const httpLink = createHttpLink({
  // Same-origin in every mode: the Vite dev proxy forwards /graphql to the API.
  uri: '/graphql',
  credentials: 'same-origin', // the login cookie
});

// A log out that is still on its way would clear the cookie of the login sent after it.
const afterLogout = setContext(() => Auth.logoutSettled());

const App: React.FC = () => {
  const navigate = useNavigate();
  const { logoutUser } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);

  const apolloClient = useMemo(() => {
    let client: ApolloClient<NormalizedCacheObject>;

    const errorLink = onError(({ graphQLErrors }) => {
      const unauthenticated = graphQLErrors?.some(
        (graphQLError) => graphQLError.extensions?.code === 'UNAUTHENTICATED'
      );

      // No session here means nothing ended: a mistyped password, or an answer after the first one.
      if (!unauthenticated || !Auth.getSessionInfo()) return;

      const reason = Auth.getExpiredReason();
      logoutUser();

      void client.clearStore().finally(() => {
        navigate(`/login?reason=${reason}`, { replace: true });
      });
    });

    client = new ApolloClient({
      link: from([errorLink, createPlainErrorsLink(), createTripCopyLink(), afterLogout, httpLink]),
      cache: new InMemoryCache(),
    });

    return client;
  }, [logoutUser, navigate]);

  return (
    <ApolloProvider client={apolloClient}>
      <div className="app-layout">
        <Header />
        <main className="app-content">
          <Outlet />
        </main>
        <Footer />
      </div>
    </ApolloProvider>
  );
};

export default App;
