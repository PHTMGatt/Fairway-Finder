// server/src/utils/formatError.ts
// Errors the app raises on purpose reach the client as they are. Anything unexpected (a database or
// code error) is logged here and answered with one plain sentence, so nothing internal leaks out.
import type { GraphQLFormattedError } from 'graphql';
import { safeMessage } from './safeLog.js';

export const formatError = (formatted: GraphQLFormattedError, error: unknown): GraphQLFormattedError => {
  if (formatted.extensions?.code !== 'INTERNAL_SERVER_ERROR') return formatted;
  console.error('Unexpected GraphQL error:', safeMessage(error));
  return {
    message: 'Something went wrong. Please try again.',
    ...(formatted.path ? { path: formatted.path } : {}),
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  };
};
