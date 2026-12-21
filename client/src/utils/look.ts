// client/src/utils/look.ts
// Look samples for Bryen's pick: ?look=a|b|c|d|e (remembered), ?look=off goes back.
// Removed once a look is chosen and folded into the design tokens.
const KEY = 'ff-look';
const LOOKS = ['a', 'b', 'c', 'd', 'e'] as const;
export type Look = (typeof LOOKS)[number];

export const parseLook = (value: string | null | undefined): Look | 'off' | null => {
  const v = value?.trim().toLowerCase();
  if (v === 'off') return 'off';
  return (LOOKS as readonly string[]).includes(v ?? '') ? (v as Look) : null;
};

export const applyLook = (search = window.location.search, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = window.localStorage, root = document.documentElement) => {
  const asked = parseLook(new URLSearchParams(search).get('look'));
  if (asked === 'off') storage.removeItem(KEY);
  else if (asked) storage.setItem(KEY, asked);
  const look = asked === 'off' ? null : asked ?? parseLook(storage.getItem(KEY));
  if (look && look !== 'off') root.dataset.look = look;
  else delete root.dataset.look;
  // A/B for Bryen: ?card=gloss shows the gloss-black card on a cream layer (this visit only).
  if (new URLSearchParams(search).get('card') === 'gloss') root.dataset.card = 'gloss';
  else delete root.dataset.card;
  return look && look !== 'off' ? look : null;
};

export const currentLook = (root: HTMLElement | undefined = typeof document === 'undefined' ? undefined : document.documentElement): Look | null => {
  const v = parseLook(root?.dataset.look);
  return v && v !== 'off' ? v : null;
};
