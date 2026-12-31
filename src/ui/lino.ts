/** Small seeded generator, so every carved edge is the same on every visit. */
export function seeded(seed: number): () => number {
  let s = Math.imul(seed | 0, 2654435761) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (text: string): number => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

const cache = new Map<string, string>();

/**
 * A hand-cut outline as a CSS clip-path: a rounded rectangle whose edges wander
 * by a pixel or two and whose corners are faceted, like lino cut with a gouge.
 * Offsets are in pixels and anchors in percent, so it never stretches.
 */
export function roughClip(seed: number, radius = 10, jitter = 1.8, cuts = 5): string {
  const id = `${seed}/${radius}/${jitter}/${cuts}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const rand = seeded(seed);
  const j = () => rand() * jitter;
  const at = (xp: number, xo: number, yp: number, yo: number) =>
    `calc(${xp.toFixed(1)}% + ${xo.toFixed(1)}px) calc(${yp.toFixed(1)}% + ${yo.toFixed(1)}px)`;
  const along = (k: number) => 16 + (68 * (k + 0.5 + (rand() - 0.5) * 0.5)) / cuts;
  const r = radius;
  const c = radius * 0.3;
  const points: string[] = [at(0, j(), 0, r), at(0, c + j(), 0, c + j()), at(0, r, 0, j())];
  for (let k = 0; k < cuts; k++) points.push(at(along(k), 0, 0, j()));
  points.push(at(100, -r, 0, j()), at(100, -c - j(), 0, c + j()), at(100, -j(), 0, r));
  for (let k = 0; k < cuts; k++) points.push(at(100, -j(), along(k), 0));
  points.push(at(100, -j(), 100, -r), at(100, -c - j(), 100, -c - j()), at(100, -r, 100, -j()));
  for (let k = cuts - 1; k >= 0; k--) points.push(at(along(k), 0, 100, -j()));
  points.push(at(0, r, 100, -j()), at(0, c + j(), 100, -c - j()), at(0, j(), 100, -r));
  for (let k = cuts - 1; k >= 0; k--) points.push(at(0, j(), along(k), 0));
  const clip = `polygon(${points.join(',')})`;
  cache.set(id, clip);
  return clip;
}

export type Shape = 'arch' | 'scroll' | 'block';

/**
 * Card outlines that can be told apart in the corner of an eye: creatures live
 * under an arch, spells are written on a scroll, buildings are cut from stone.
 */
export function shapeClip(shape: Shape, seed: number, jitter = 0.8): string {
  const id = `${shape}/${seed}/${jitter}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const rand = seeded(seed);
  const j = () => (rand() - 0.5) * jitter;
  const points: [number, number][] = [];
  if (shape === 'arch') {
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const u = -1 + (2 * i) / steps;
      const y = 17 * (1 - (1 - Math.abs(u) ** 2.5) ** (1 / 2.5));
      points.push([50 + 50 * u, Math.max(0, y + (i % steps === 0 ? 0 : j() * 0.6))]);
    }
    points.push([100, 60 + j()], [100, 96], [97, 100], [50, 99.6], [3, 100], [0, 96], [0.4, 55 + j()]);
  } else if (shape === 'scroll') {
    // A roll at each end, wider than the sheet between them.
    points.push([2, 0.6], [30, 0], [70, 0.5], [98, 0], [100, 2.5], [100, 7], [98, 9.4], [94.5, 10]);
    for (const y of [24, 40, 56, 72]) points.push([95 + j() * 1.6, y]);
    points.push([94.5, 90], [98, 90.6], [100, 93], [100, 97.5], [98, 100], [70, 99.5], [30, 100], [2, 99.4], [0, 97], [0, 93], [2, 90.6], [5.5, 90]);
    for (const y of [72, 56, 40, 24]) points.push([5 + j() * 1.6, y]);
    points.push([5.5, 10], [2, 9.4], [0, 7], [0, 2.5]);
  } else {
    // Square stones, one proud of the next, with a joint between.
    points.push([0, 0], [31, 0], [32.5, 1.5], [34, 0], [66, 0], [67.5, 1.5], [69, 0], [100, 0]);
    const side = [18, 34, 50, 66, 82];
    side.forEach((y, i) => { const a = i % 2 ? 0 : 3; points.push([100 - (3 - a), y], [100 - a, y]); });
    points.push([97, 100], [69, 100], [67.5, 98.5], [66, 100], [34, 100], [32.5, 98.5], [31, 100], [3, 100]);
    [...side].reverse().forEach((y, i) => { const a = i % 2 ? 0 : 3; points.push([a, y], [3 - a, y]); });
  }
  const clip = `polygon(${points.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(',')})`;
  cache.set(id, clip);
  return clip;
}

/** The scalloped edge of a wax seal. */
export function sealClip(lobes = 9): string {
  const points = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const r = 46 + 3.6 * Math.cos(a * lobes) + 1.2 * Math.sin(a * 4);
    return `${(50 + r * Math.cos(a)).toFixed(1)}% ${(50 + r * Math.sin(a)).toFixed(1)}%`;
  });
  return `polygon(${points.join(',')})`;
}

/** A jagged star for impacts, as a clip-path. */
export function starClip(seed: number, spikes = 11): string {
  const rand = seeded(seed);
  const points: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (Math.PI * i) / spikes;
    const reach = i % 2 === 0 ? 38 + rand() * 12 : 16 + rand() * 8;
    points.push(`${(50 + Math.cos(angle) * reach).toFixed(1)}% ${(50 + Math.sin(angle) * reach).toFixed(1)}%`);
  }
  return `polygon(${points.join(',')})`;
}
