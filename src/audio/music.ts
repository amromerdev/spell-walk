import { nextRandom } from '../engine/rng';
import { midi, noiseBuffer, pluck, tone } from './synth';

/**
 * Night music, composed for Spell Walk and performed live by the browser. Slow
 * pads drift through eight bars; a thumb piano picks sparse notes from each
 * chord; crickets and a little wind sit underneath. The harmony loops, but the
 * piano is chosen afresh each time, so it never quite repeats.
 */
export const BAR = 6; // seconds
const CHORDS = [
  [38, 57, 62, 65], [38, 57, 60, 64], [43, 55, 59, 62], [43, 57, 59, 64],
  [41, 57, 60, 64], [36, 55, 60, 64], [45, 55, 60, 62], [45, 52, 57, 64],
];
const SCALE = [62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81];

let rng = 20261230;
const roll = (): number => {
  const r = nextRandom(rng);
  rng = r.seed;
  return r.value;
};

/** Schedules one bar starting at time t. Works the same live and in an offline render. */
export function playBar(ctx: BaseAudioContext, out: AudioNode, bar: number, t: number): void {
  const chord = CHORDS[bar % CHORDS.length]!;
  chord.forEach((n, i) => {
    for (const detune of i === 0 ? [0] : [-6, 5]) {
      tone(ctx, out, { t, from: midi(n), type: i === 0 ? 'sine' : 'triangle', detune, gain: i === 0 ? 0.13 : 0.028, attack: 2.4, decay: BAR - 0.4 });
    }
  });
  const inChord = SCALE.filter((n) => chord.some((c) => (n - c) % 12 === 0));
  for (let step = 0; step < 12; step++) {
    if (roll() > (step % 4 === 0 ? 0.5 : 0.17)) continue;
    const pool = roll() < 0.78 ? inChord : SCALE;
    pluck(ctx, out, t + (step * BAR) / 12 + roll() * 0.03, midi(pool[Math.floor(roll() * pool.length)]!), 0.045 + roll() * 0.045, 1.5);
  }
  // Crickets: short chirps of three or four pulses.
  for (let at = roll() * 1.4; at < BAR; at += 1.1 + roll() * 2.4) {
    const hz = 4100 + roll() * 500;
    for (let k = 0; k < 3 + Math.floor(roll() * 2); k++) tone(ctx, out, { t: t + at + k * 0.055, from: hz, gain: 0.0065, attack: 0.012, decay: 0.028 });
  }
}

/** A faint, slowly moving wind. Runs until stopped. */
export function startWind(ctx: BaseAudioContext, out: AudioNode): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 340;
  filter.Q.value = 0.7;
  const sway = ctx.createOscillator();
  const depth = ctx.createGain();
  sway.frequency.value = 0.07;
  depth.gain.value = 170;
  sway.connect(depth).connect(filter.frequency);
  const level = ctx.createGain();
  level.gain.value = 0.018;
  src.connect(filter).connect(level).connect(out);
  src.start();
  sway.start();
}
