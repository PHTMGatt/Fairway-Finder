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
  credentials: 'include',
});

const authLink = setContext((_, { headers }) => {
  const token = Auth.getToken();
  return {
    headers: {
      ...headers,
      authorization: token ? `Bearer ${token}` : '',
    },
  };
});

const App: React.FC = () => {
  const navigate = useNavigate();
  const { logoutUser } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);

  const apolloClient = useMemo(() => {
    let client: ApolloClient<NormalizedCacheObject>;
    let handlingAuthError = false;

    const errorLink = onError(({ graphQLErrors }) => {
      const unauthenticated = graphQLErrors?.some(
        (graphQLError) => graphQLError.extensions?.code === 'UNAUTHENTICATED'
      );

      if (!unauthenticated || handlingAuthError) return;
      handlingAuthError = true;

      const token = Auth.getToken();
      const reason = token ? Auth.getExpiredReasonFromToken(token) : 'expired';
      logoutUser();

      void client.clearStore().finally(() => {
        navigate(`/login?reason=${reason}`, { replace: true });
      });
    });

    client = new ApolloClient({
      link: from([errorLink, createPlainErrorsLink(), createTripCopyLink(), authLink, httpLink]),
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
