import { midi, noise, pluck, tone } from './synth';

type Recipe = (ctx: BaseAudioContext, out: AudioNode, t: number) => void;

const notes = (ctx: BaseAudioContext, out: AudioNode, t: number, list: number[], gap: number, gain: number, decay: number) =>
  list.forEach((n, i) => pluck(ctx, out, t + i * gap, midi(n), gain, decay));

/**
 * Every sound effect, synthesised. Paper, soil, wood and thumb piano: things
 * you might find on an allotment at night. Tuned to D so they sit with the music.
 */
export const SFX = {
  // Cards and turns
  shuffle: (c, o, t) => { for (let i = 0; i < 9; i++) noise(c, o, { t: t + i * 0.055 + (i % 2) * 0.012, filter: 'bandpass', from: 2100 + (i % 3) * 500, to: 3600, q: 1.1, gain: 0.7, decay: 0.05 }); },
  draw: (c, o, t) => { noise(c, o, { t, filter: 'bandpass', from: 1400, to: 4600, q: 0.9, gain: 0.75, attack: 0.02, decay: 0.14 }); },
  play: (c, o, t) => { noise(c, o, { t, filter: 'bandpass', from: 900, to: 2600, q: 0.8, gain: 0.32, attack: 0.05, decay: 0.16 }); tone(c, o, { t: t + 0.1, from: 240, to: 150, gain: 0.2, decay: 0.1 }); },
  burn: (c, o, t) => { noise(c, o, { t, filter: 'highpass', from: 3800, to: 1500, gain: 0.24, attack: 0.03, decay: 0.4 }); },
  spend: (c, o, t) => { noise(c, o, { t, filter: 'lowpass', from: 1700, to: 300, gain: 0.6, attack: 0.012, decay: 0.18 }); tone(c, o, { t, from: 880, to: 520, gain: 0.2, decay: 0.12 }); }, // a candle pinched out
  turn: (c, o, t) => { notes(c, o, t, [62, 69], 0.13, 0.34, 0.9); },
  walkGained: (c, o, t) => { notes(c, o, t, [74, 78], 0.08, 0.22, 0.4); },

  // Creatures
  plant: (c, o, t) => { tone(c, o, { t, from: 150, to: 52, gain: 0.8, decay: 0.24 }); noise(c, o, { t, filter: 'lowpass', from: 900, to: 180, gain: 0.55, decay: 0.2 }); for (let i = 0; i < 4; i++) noise(c, o, { t: t + 0.09 + i * 0.035, filter: 'bandpass', from: 700 + i * 260, q: 5, gain: 0.2, decay: 0.03 }); },
  walk: (c, o, t) => { [0, 0.13, 0.26].forEach((d, i) => { tone(c, o, { t: t + d, from: 190 - i * 14, to: 90, gain: 0.36, decay: 0.07 }); noise(c, o, { t: t + d, filter: 'bandpass', from: 520, q: 1.4, gain: 0.34, decay: 0.06 }); }); },
  shove: (c, o, t) => { noise(c, o, { t, filter: 'lowpass', from: 420, to: 1300, gain: 0.5, attack: 0.06, decay: 0.2 }); tone(c, o, { t: t + 0.05, from: 120, to: 200, type: 'triangle', gain: 0.26, decay: 0.16 }); },
  sleep: (c, o, t) => { tone(c, o, { t, from: midi(69), to: midi(65), gain: 0.2, attack: 0.05, decay: 0.32 }); tone(c, o, { t: t + 0.22, from: midi(65), to: midi(62), gain: 0.18, attack: 0.05, decay: 0.45 }); },
  spark: (c, o, t) => { notes(c, o, t, [74, 78, 81, 86], 0.045, 0.24, 0.5); noise(c, o, { t, filter: 'highpass', from: 5200, gain: 0.14, attack: 0.02, decay: 0.32 }); },
  boost: (c, o, t) => { tone(c, o, { t, from: 294, to: 587, type: 'triangle', gain: 0.26, attack: 0.02, decay: 0.24 }); },
  heal: (c, o, t) => { notes(c, o, t, [66, 69, 74], 0.07, 0.22, 0.6); },
  fall: (c, o, t) => { tone(c, o, { t, from: 330, to: 82, type: 'triangle', gain: 0.34, attack: 0.01, decay: 0.42 }); noise(c, o, { t: t + 0.24, filter: 'lowpass', from: 700, to: 160, gain: 0.4, decay: 0.24 }); },

  shield: (c, o, t) => { tone(c, o, { t, from: midi(74), gain: 0.22, decay: 0.7 }); tone(c, o, { t: t + 0.05, from: midi(81), gain: 0.18, decay: 0.8 }); tone(c, o, { t: t + 0.05, from: midi(93), gain: 0.06, decay: 0.4 }); }, // a glass dome set down
  shieldBreak: (c, o, t) => { [0, 0.03, 0.05, 0.09, 0.14].forEach((d, i) => tone(c, o, { t: t + d, from: 1700 + ((i * 911) % 1900), gain: 0.16, decay: 0.12 })); noise(c, o, { t, filter: 'highpass', from: 4200, gain: 0.4, attack: 0.002, decay: 0.14 }); },
  gate: (c, o, t) => { tone(c, o, { t, from: 330, to: 220, type: 'triangle', gain: 0.4, decay: 0.09 }); tone(c, o, { t: t + 0.09, from: 440, to: 300, type: 'triangle', gain: 0.34, decay: 0.12 }); noise(c, o, { t, filter: 'bandpass', from: 900, to: 1700, q: 2, gain: 0.3, decay: 0.1 }); }, // a wooden latch

  // Combat
  lunge: (c, o, t) => { noise(c, o, { t, filter: 'bandpass', from: 380, to: 2300, q: 1.3, gain: 0.95, attack: 0.09, decay: 0.08 }); },
  impact: (c, o, t) => { tone(c, o, { t, from: 210, to: 46, gain: 0.75, decay: 0.2 }); noise(c, o, { t, filter: 'lowpass', from: 3400, to: 240, gain: 0.75, attack: 0.002, decay: 0.12 }); tone(c, o, { t, from: 640, to: 300, type: 'square', gain: 0.1, decay: 0.04 }); },
  gardener: (c, o, t) => { tone(c, o, { t, from: 130, to: 38, gain: 1, decay: 0.42 }); noise(c, o, { t, filter: 'lowpass', from: 1500, to: 120, gain: 0.6, attack: 0.002, decay: 0.26 }); tone(c, o, { t: t + 0.03, from: midi(50), to: midi(49), type: 'triangle', gain: 0.26, decay: 0.4 }); },
  hurt: (c, o, t) => { tone(c, o, { t, from: 280, to: 100, type: 'triangle', gain: 0.5, decay: 0.12 }); noise(c, o, { t, filter: 'bandpass', from: 1500, to: 500, gain: 0.42, decay: 0.09 }); },

  // Spells
  spell: (c, o, t) => { noise(c, o, { t, filter: 'bandpass', from: 500, to: 3800, q: 2.4, gain: 0.34, attack: 0.16, decay: 0.3 }); notes(c, o, t + 0.12, [74, 81], 0.06, 0.2, 0.6); },
  'slug-rain': (c, o, t) => { [0, 0.07, 0.12, 0.2, 0.26, 0.35, 0.41].forEach((d, i) => { tone(c, o, { t: t + d, from: 420 - (i * 37) % 160, to: 130, gain: 0.36, decay: 0.09, glide: 0.06 }); noise(c, o, { t: t + d, filter: 'lowpass', from: 1000, to: 260, q: 4, gain: 0.3, decay: 0.08 }); }); },
  'second-helping': (c, o, t) => { tone(c, o, { t, from: 1180, gain: 0.22, decay: 0.7 }); tone(c, o, { t, from: 2890, gain: 0.1, decay: 0.4 }); tone(c, o, { t: t + 0.16, from: 1570, gain: 0.2, decay: 0.7 }); }, // lid and spoon
  'midnight-stroll': (c, o, t) => { [0, 0.16, 0.32, 0.48].forEach((d) => noise(c, o, { t: t + d, filter: 'bandpass', from: 2300, to: 1300, q: 1.2, gain: 0.26, attack: 0.02, decay: 0.08 })); notes(c, o, t + 0.05, [69, 74, 76, 81], 0.16, 0.18, 0.5); },
  'hard-frost': (c, o, t) => { noise(c, o, { t, filter: 'highpass', from: 6800, to: 2600, gain: 0.24, attack: 0.2, decay: 0.6 }); [0, 0.09, 0.15, 0.27, 0.38].forEach((d, i) => tone(c, o, { t: t + d, from: 2200 + ((i * 733) % 1500), gain: 0.13, decay: 0.24 })); },

  // Buildings
  build: (c, o, t) => { [0, 0.15].forEach((d) => { tone(c, o, { t: t + d, from: 420, to: 260, type: 'triangle', gain: 0.5, decay: 0.07 }); noise(c, o, { t: t + d, filter: 'bandpass', from: 1700, q: 2, gain: 0.36, decay: 0.04 }); }); },
  'potting-shed': (c, o, t) => { tone(c, o, { t, from: 190, to: 330, type: 'sawtooth', gain: 0.16, attack: 0.05, decay: 0.24 }); tone(c, o, { t: t + 0.3, from: 300, to: 170, type: 'triangle', gain: 0.4, decay: 0.09 }); }, // door creak, latch
  'bottle-hive': (c, o, t) => { for (const f of [176, 183, 352]) tone(c, o, { t, from: f, to: f * 1.12, type: 'sawtooth', gain: 0.16, attack: 0.09, decay: 0.38 }); },
  'rain-barrel': (c, o, t) => { [0, 0.17, 0.29].forEach((d, i) => tone(c, o, { t: t + d, from: 520 + i * 130, to: 1300 + i * 160, gain: 0.26, decay: 0.08, glide: 0.06 })); },

  // Party
  join: (c, o, t) => { notes(c, o, t, [69, 74, 78], 0.075, 0.28, 0.6); },
  leave: (c, o, t) => { notes(c, o, t, [69, 62], 0.12, 0.22, 0.5); },
  victory: (c, o, t) => { notes(c, o, t, [62, 66, 69, 74, 73, 74, 81], 0.15, 0.36, 1.3); for (const n of [50, 57, 66]) tone(c, o, { t: t + 0.9, from: midi(n), type: 'triangle', gain: 0.15, attack: 0.3, decay: 1.6 }); },
  defeat: (c, o, t) => { notes(c, o, t, [65, 64, 60, 57], 0.27, 0.3, 1.2); for (const n of [45, 52, 60]) tone(c, o, { t: t + 0.8, from: midi(n), type: 'triangle', gain: 0.13, attack: 0.35, decay: 1.5 }); },
} satisfies Record<string, Recipe>;

export type SfxName = keyof typeof SFX;
export const isSfx = (name: string): name is SfxName => name in SFX;
