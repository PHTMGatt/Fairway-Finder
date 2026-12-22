// When the API can't be reached, or answers without one of our own messages, people read a sentence
// they can act on, not "Response not successful: Received status code 500".
import { ApolloLink, Observable } from '@apollo/client';
import type { FetchResult } from '@apollo/client';

export const NO_CONNECTION = 'No connection. Check your signal and try again.';
export const SERVER_DOWN = "The server isn't answering right now. Wait a minute and try again.";

/** The sentence for a failed request, or null when the error already carries our own message. */
export const plainMessage = (error: { statusCode?: number; result?: unknown }): string | null => {
  if (error.statusCode === undefined) return error instanceof TypeError ? NO_CONNECTION : null;
  const result = error.result as { error?: unknown; errors?: unknown[] } | string | undefined;
  if (typeof result === 'object' && result?.errors?.length) return null;
  if (typeof result === 'object' && typeof result?.error === 'string') return result.error;
  return SERVER_DOWN;
};

/** Apollo link: rewords the message only; status code and type stay for the offline scorecard. */
export const createPlainErrorsLink = () =>
  new ApolloLink(
    (operation, forward) =>
      new Observable<FetchResult>((observer) => {
        const subscription = forward(operation).subscribe({
          next: (result) => observer.next(result),
          error: (error) => {
            const message = plainMessage(error);
            if (message) error.message = message;
            observer.error(error);
          },
          complete: () => observer.complete(),
        });
        return () => subscription.unsubscribe();
      })
  );
