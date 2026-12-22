// The rounds opened on this phone keep working with no signal: the last answer for a trip is stored
// here, and used when the network gives none. Scores typed offline are kept by scoreOutbox.ts.
import { ApolloLink, Observable } from '@apollo/client';
import type { FetchResult } from '@apollo/client';
import { isNetworkFailure } from '../components/ScoreCard/scoreOutbox';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type SavedTrip = Record<string, unknown> & { _id: string };

export const TRIP_COPY_KEY = 'ff-trip-copy';
const MAX_TRIPS = 5;

const isTrip = (value: unknown): value is SavedTrip =>
  typeof (value as SavedTrip | null)?._id === 'string';

/** Newest first. */
const readCopies = (store: Store): SavedTrip[] => {
  try {
    const parsed = JSON.parse(store.getItem(TRIP_COPY_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isTrip) : [];
  } catch {
    return [];
  }
};

const writeCopies = (store: Store, trips: SavedTrip[]) => {
  try {
    if (trips.length) store.setItem(TRIP_COPY_KEY, JSON.stringify(trips.slice(0, MAX_TRIPS)));
    else store.removeItem(TRIP_COPY_KEY);
  } catch {
    // Storage full or blocked: the round still works online.
  }
};

export const savedTrip = (store: Store, id: unknown) => readCopies(store).find((trip) => trip._id === id);

/** Keeps the copies in step with every answer: a loaded trip, a saved score, a deleted trip. */
export const recordResult = (
  store: Store,
  operation: { operationName: string; variables: Record<string, unknown> },
  data: Record<string, unknown> | null | undefined
) => {
  if (!data) return;
  const copies = readCopies(store);
  if (operation.operationName === 'Trip') {
    const others = copies.filter((trip) => trip._id !== operation.variables.id);
    writeCopies(store, isTrip(data.trip) ? [data.trip, ...others] : others);
    return;
  }
  for (const [field, value] of Object.entries(data)) {
    if (!isTrip(value) || !copies.some((trip) => trip._id === value._id)) continue;
    writeCopies(
      store,
      field === 'deleteTrip'
        ? copies.filter((trip) => trip._id !== value._id)
        : copies.map((trip) => (trip._id === value._id ? { ...trip, ...value } : trip))
    );
  }
};

/** Apollo link: remembers opened trips, and answers "Trip" from the phone when there is no signal. */
export const createTripCopyLink = (store: Store = window.localStorage) =>
  new ApolloLink(
    (operation, forward) =>
      new Observable<FetchResult>((observer) => {
        const subscription = forward(operation).subscribe({
          next: (result) => {
            if (!result.errors?.length) recordResult(store, operation, result.data);
            observer.next(result);
          },
          error: (error) => {
            const copy =
              operation.operationName === 'Trip' && isNetworkFailure(error)
                ? savedTrip(store, operation.variables.id)
                : undefined;
            if (!copy) return observer.error(error);
            observer.next({ data: { trip: copy } });
            observer.complete();
          },
          complete: () => observer.complete(),
        });
        return () => subscription.unsubscribe();
      })
  );
