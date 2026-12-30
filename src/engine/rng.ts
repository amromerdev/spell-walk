/** mulberry32. The whole generator is one integer, so it lives in the game state. */
export function nextRandom(seed: number): { value: number; seed: number } {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}

export function shuffle<T>(items: readonly T[], seed: number): { items: T[]; seed: number } {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const r = nextRandom(seed);
    seed = r.seed;
    const j = Math.floor(r.value * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return { items: out, seed };
}
