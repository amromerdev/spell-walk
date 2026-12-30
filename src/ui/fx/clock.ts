/**
 * One place for animation timing: the 1x / 2x toggle and reduced motion.
 * Every duration in play.ts goes through here.
 */
export type Speed = 1 | 2;

const KEY = 'spell-walk:speed';
const listeners = new Set<() => void>();
let speed: Speed = 1;
let reduced = false;
let hurry = 1;

/** Scales a duration written for 1x. Reduced motion keeps short pauses so the order of events stays readable. */
export function scaled(ms: number, s: Speed, isReduced: boolean): number {
  return (isReduced ? Math.min(ms, 220) * 0.6 : ms) / s;
}

/** The pause at the moment of impact. Kept within 40 to 80 ms at either speed; dropped for reduced motion. */
export function hitStop(s: Speed, isReduced: boolean): number {
  return isReduced ? 0 : s === 1 ? 70 : 45;
}

export const clock = {
  get speed(): Speed { return speed; },
  get reduced(): boolean { return reduced; },
  /** Milliseconds, for timers. */
  ms: (ms: number): number => scaled(ms, speed, reduced) / hurry,
  /** Seconds, for Motion. */
  s: (ms: number): number => scaled(ms, speed, reduced) / hurry / 1000,
  /** Party screens speed up by this much while they are behind the server. */
  setHurry(factor: number): void { hurry = factor; },
  hitStop: (): number => hitStop(speed, reduced),
  /** Real time, so a slow frame rate cannot stall the game. */
  wait: (ms: number): Promise<void> => new Promise((done) => setTimeout(done, scaled(ms, speed, reduced) / hurry)),
  setSpeed(next: Speed): void {
    speed = next;
    try { localStorage.setItem(KEY, String(next)); } catch { /* private mode: keep it for this visit only */ }
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

if (typeof window !== 'undefined') {
  try { if (localStorage.getItem(KEY) === '2') speed = 2; } catch { /* ignore */ }
  const query = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduced = query.matches;
  query.addEventListener('change', (e) => {
    reduced = e.matches;
    listeners.forEach((l) => l());
  });
}
