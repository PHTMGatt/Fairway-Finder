// client/src/pages/DashBoard/saveMyData.ts

/** The file text: readable JSON without GraphQL's own labels. */
export const myDataFile = (me: unknown): string =>
  JSON.stringify(me, (key, value: unknown) => (key === '__typename' ? undefined : value), 2);

/** Saves everything stored about the person as a file on this device. */
export const saveMyData = (me: unknown) => {
  if (!me) throw new Error('Could not get your data. Try again.');
  const url = URL.createObjectURL(new Blob([myDataFile(me)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'fairway-finder-my-data.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
