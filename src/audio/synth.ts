/** Two building blocks, a pitched tone and shaped noise, that every sound in the game is made from. */

interface Shape {
  /** Start time, seconds, on the context's clock. */
  t: number;
  /** Peak loudness, 0 to 1. */
  gain: number;
  attack?: number;
  /** Seconds from the peak down to silence. */
  decay: number;
}
interface Tone extends Shape { from: number; to?: number; type?: OscillatorType; glide?: number; detune?: number }
interface Noise extends Shape { filter: BiquadFilterType; from: number; to?: number; q?: number }

function envelope(ctx: BaseAudioContext, out: AudioNode, { t, gain, attack = 0.004, decay }: Shape): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

export function tone(ctx: BaseAudioContext, out: AudioNode, o: Tone): void {
  const end = o.t + (o.attack ?? 0.004) + o.decay;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.detune.value = o.detune ?? 0;
  osc.frequency.setValueAtTime(o.from, o.t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.t + (o.glide ?? o.decay));
  osc.connect(envelope(ctx, out, o));
  osc.start(o.t);
  osc.stop(end + 0.02);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let s = 1234567;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      data[i] = s / 2 ** 31;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

export function noise(ctx: BaseAudioContext, out: AudioNode, o: Noise): void {
  const end = o.t + (o.attack ?? 0.004) + o.decay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter;
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.from, o.t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, end);
  src.connect(filter).connect(envelope(ctx, out, o));
  src.start(o.t, (o.t * 7.3) % 1.5);
  src.stop(end + 0.02);
}

/** A thumb-piano note: a soft body with a quick, bright pluck on top. */
export function pluck(ctx: BaseAudioContext, out: AudioNode, t: number, hz: number, gain: number, decay = 0.9): void {
  tone(ctx, out, { t, from: hz, gain, decay });
  tone(ctx, out, { t, from: hz * 2.01, gain: gain * 0.28, decay: decay * 0.45 });
  tone(ctx, out, { t, from: hz * 5.4, gain: gain * 0.12, decay: 0.07 });
}

export const midi = (note: number): number => 440 * 2 ** ((note - 69) / 12);
