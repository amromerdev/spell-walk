import { seeded } from './lino';

const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** Short gouge marks, the strokes a carving tool leaves in the background of a lino block. */
function gouges(seed: number, colour: string, opacity: number, count: number, size = 132): string {
  const rand = seeded(seed);
  let marks = '';
  for (let i = 0; i < count; i++) {
    const length = 5 + rand() * 13;
    const angle = ((28 + rand() * 30) * Math.PI) / 180;
    const x = length + rand() * (size - 2 * length);
    const y = length + rand() * (size - 2 * length);
    const dx = Math.cos(angle) * length;
    const dy = -Math.sin(angle) * length;
    const bend = (rand() - 0.5) * 3;
    marks += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}q${(dx / 2 + bend).toFixed(1)} ${(dy / 2 + bend).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}" stroke-width="${(0.9 + rand() * 1.3).toFixed(1)}"/>`;
  }
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><g fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-linecap="round">${marks}</g></svg>`);
}

/** Speckle where the ink did not take (cream) or the paper picked up dirt (night). */
function speckle(seed: number, rgb: string, cutoff: number): string {
  return uri(`<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.92" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${rgb.split(' ')[0]} 0 0 0 0 ${rgb.split(' ')[1]} 0 0 0 0 ${rgb.split(' ')[2]} 5 0 0 0 ${cutoff}"/></filter><rect width="260" height="260" filter="url(#n)"/></svg>`);
}

/** Builds the print textures once and hands them to CSS as variables. */
export function installTextures(): void {
  const root = document.documentElement.style;
  root.setProperty('--tx-gouge-cream', gouges(11, '#f6eeda', 0.13, 30));
  root.setProperty('--tx-gouge-night', gouges(23, '#10201f', 0.2, 30));
  root.setProperty('--tx-gouge-faint', gouges(37, '#10201f', 0.07, 22));
  root.setProperty('--tx-gouge-board', gouges(41, '#f6eeda', 0.05, 26, 180));
  root.setProperty('--tx-speck-cream', speckle(4, '0.96 0.93 0.85', -3.32));
  root.setProperty('--tx-speck-night', speckle(9, '0.04 0.08 0.08', -3.22));
}
