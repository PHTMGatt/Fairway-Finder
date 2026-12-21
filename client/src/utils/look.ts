// client/src/utils/look.ts
// The design scope. Every style in styles/looks.css is written under [data-look='e'] (the look Bryen
// chose on 2026-12-21: sunset cream, glossy black cards, green-striped sidebar). The A/B switches
// (?look=, ?card=, ?bg=) are gone; this only sets the scope and clears what older visits stored.
const LEGACY_KEY = 'ff-look';
export const DESIGN_SCOPE = 'e';

export const applyLook = (
  storage: Pick<Storage, 'removeItem'> = window.localStorage,
  root: Pick<HTMLElement, 'dataset'> = document.documentElement
): void => {
  root.dataset.look = DESIGN_SCOPE;
  delete root.dataset.card;
  delete root.dataset.bg;
  try {
    storage.removeItem(LEGACY_KEY);
  } catch {
    // Storage can be blocked (private mode); the scope is set either way.
  }
};
