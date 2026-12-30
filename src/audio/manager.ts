import { BAR, playBar, startWind } from './music';
import { isSfx, SFX, type SfxName } from './sfx';

export interface AudioPrefs {
  sfx: boolean;
  music: boolean;
  muted: boolean;
}

const KEY = 'spell-walk:audio';
const LEVEL = { sfx: 0.75, music: 0.6 };
/** The same sound this close together is one sound. */
const REPEAT_MS = 35;

/**
 * All sound goes through here. Nothing is created until the first tap or key
 * press, because browsers keep audio silent before that.
 *
 * Phones in a party start muted: the TV plays for the room.
 */
class AudioManager {
  prefs: AudioPrefs = { sfx: true, music: true, muted: false };
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private listeners = new Set<() => void>();
  private last = new Map<string, number>();
  private bar = 0;
  private nextBar = 0;
  private key = KEY;
  /** Names played so far. Lets a test see what would have been heard. */
  readonly heard: Partial<Record<SfxName, number>> = {};

  /** Which screen this is. Phones remember their own settings and start muted. */
  setRole(role: 'main' | 'phone'): void {
    this.key = role === 'phone' ? `${KEY}:phone` : KEY;
    this.prefs = { sfx: true, music: role === 'main', muted: role === 'phone' };
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) ?? 'null') as Partial<AudioPrefs> | null;
      for (const k of ['sfx', 'music', 'muted'] as const) if (typeof saved?.[k] === 'boolean') this.prefs[k] = saved[k];
    } catch { /* private mode: use the defaults */ }
    this.mix();
    this.tell();
  }

  /** Listens for the first gesture, and for any later one if the browser has paused sound. */
  listenForGesture(): void {
    const wake = () => this.unlock();
    for (const type of ['pointerup', 'keydown', 'touchend'] as const) window.addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden && this.key !== KEY) void this.ctx.suspend();
      else void this.ctx.resume().then(this.tell, () => {});
    });
  }

  get ready(): boolean {
    return this.ctx?.state === 'running';
  }

  unlock(): void {
    if (!this.ctx) {
      if (this.prefs.muted) return;
      try { this.build(); } catch { return; /* no Web Audio here: the game plays on in silence */ }
    }
    if (this.ctx!.state !== 'running') void this.ctx!.resume().then(this.tell, () => {});
  }

  private build(): void {
    const ctx = new AudioContext();
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.ratio.value = 5;
    this.master = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(squash).connect(ctx.destination);
    this.musicBus.gain.value = 0;
    this.master.gain.value = 0;
    this.ctx = ctx;
    startWind(ctx, this.musicBus);
    this.nextBar = ctx.currentTime + 0.4;
    setInterval(() => this.schedule(), 1000);
    this.schedule();
    this.mix();
    ctx.addEventListener('statechange', this.tell);
  }

  /** Keeps a bar or two of music queued. Timers slow down in hidden tabs; the queue covers the gap. */
  private schedule(): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || !this.prefs.music || this.prefs.muted) return;
    if (this.nextBar < ctx.currentTime) this.nextBar = ctx.currentTime + 0.1;
    while (this.nextBar < ctx.currentTime + BAR * 1.5) {
      playBar(ctx, this.musicBus, this.bar++, this.nextBar);
      this.nextBar += BAR;
    }
  }

  private mix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.prefs.muted ? 0 : 1, now, 0.03);
    this.sfxBus.gain.setTargetAtTime(this.prefs.sfx ? LEVEL.sfx : 0, now, 0.03);
    this.musicBus.gain.setTargetAtTime(this.prefs.music ? LEVEL.music : 0, now, 0.5);
  }

  set(patch: Partial<AudioPrefs>): void {
    this.prefs = { ...this.prefs, ...patch };
    try { localStorage.setItem(this.key, JSON.stringify(this.prefs)); } catch { /* keep it for this visit */ }
    this.unlock();
    this.mix();
    this.schedule();
    this.tell();
  }

  play(name: string, delay = 0): void {
    if (!isSfx(name)) return;
    const now = performance.now() + delay * 1000;
    if (now - (this.last.get(name) ?? -Infinity) < REPEAT_MS) return;
    this.last.set(name, now);
    this.heard[name] = (this.heard[name] ?? 0) + 1;
    if (!this.ready || this.prefs.muted || !this.prefs.sfx) return;
    // Music steps back under the big moments.
    if (name === 'victory' || name === 'defeat') {
      const t = this.ctx!.currentTime;
      this.musicBus.gain.setTargetAtTime(this.prefs.music ? LEVEL.music * 0.25 : 0, t, 0.1);
      this.musicBus.gain.setTargetAtTime(this.prefs.music ? LEVEL.music : 0, t + 3, 1);
    }
    SFX[name](this.ctx!, this.sfxBus, this.ctx!.currentTime + delay + 0.005);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private version = 0;
  /** Changes whenever anything a control shows has changed. */
  snapshot = (): number => this.version;
  private tell = (): void => {
    this.version++;
    this.listeners.forEach((l) => l());
  };
}

export const audio = new AudioManager();
