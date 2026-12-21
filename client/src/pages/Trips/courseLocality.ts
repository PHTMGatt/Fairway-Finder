// Short "City, ST" line for the collapsed course row on phones. The full address stays in the
// Details card, so this only needs to identify where the course is.
//
// Rule: drop a trailing country, strip postal codes from the end of the last part, drop street
// lines, and keep the last two remaining parts. Anything it can't shorten comes back as given.

const COUNTRY = /^(usa|us|u\.s\.a?\.?|united states( of america)?|uk|united kingdom|great britain)$/i;
const POSTAL_TAIL = /(\s+\S*\d\S*)+$/; // "IL 62704", "ON M5V 2T6", "St Andrews KY16 9SF"
const STREET = /^\d/; // "120 Fairway Dr", "1-2-3 Chuo"

export const courseLocality = (address: string): string => {
  const full = address.trim();
  let parts = full
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return full;

  // A trailing country: a known name, or any digit-free word longer than a 2-letter region code.
  const last = parts[parts.length - 1];
  if (parts.length >= 3 && (COUNTRY.test(last) || (!/\d/.test(last) && !/^[A-Z]{2}$/.test(last)))) {
    parts = parts.slice(0, -1);
  }

  parts = parts
    .map((part, i) => (i === parts.length - 1 ? part.replace(POSTAL_TAIL, '').trim() : part))
    .filter((part) => part && !/^\S*\d\S*$/.test(part));

  let kept = parts.slice(-2);
  if (kept.length === 2 && STREET.test(kept[0])) kept = kept.slice(1);
  const short = kept.join(', ');
  return short || full;
};
