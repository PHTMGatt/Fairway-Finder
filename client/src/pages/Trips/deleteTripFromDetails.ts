// client/src/pages/Trips/deleteTripFromDetails.ts
// Deleting from the trip page itself: same confirm and error text as the trip list,
// then leave the page, because the trip it shows no longer exists.
import {
  deleteTripWithConfirmation,
  DeleteTripMutation,
} from '../../components/TripList/TripList.utils';

export const deleteTripFromDetails = async (
  trip: { _id: string; name: string },
  deleteTrip: DeleteTripMutation,
  confirmDelete: (message: string) => boolean,
  leave: () => void
): Promise<string | null> => {
  let deleted = false;
  const message = await deleteTripWithConfirmation(
    trip,
    async (options) => {
      await deleteTrip(options);
      deleted = true;
    },
    confirmDelete
  );
  if (deleted) leave();
  return message;
};
