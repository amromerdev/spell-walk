/**
 * Art slots. Drop `art/<card-id>.png` (or .webp / .jpg) into the repository and
 * that card's token and card face use it in place of the placeholder icon.
 * See art/README.md and docs/art-style.md.
 */
const files = import.meta.glob('/art/*.{png,webp,jpg,jpeg,avif}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const ART: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace(/\.\w+$/, ''), url]),
);

export const artFor = (cardId: string): string | undefined => ART[cardId];

/** A cut-out with a see-through background, for the piece that stands on the board. */
export const standeeFor = (cardId: string): string | undefined => ART[`${cardId}-standee`];
