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
