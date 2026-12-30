import { animate } from 'motion/react';
import { applyAction, type Action, type GameState } from '../../engine';
import { clock } from '../fx/clock';
import { toCues, type Cue } from '../fx/cues';
import type { PlayContext } from '../fx/play';
import { viewOf } from '../fx/view';
import { NOTHING, Stage, type Snapshot } from '../stage';
import type { Scene } from './pages';

/** watch: the demo plays. try: the player has a go. done: nothing left but to watch again. */
export type Phase = 'watch' | 'try' | 'done';
export interface Lesson { phase: Phase; caption: string; success: boolean }

/**
 * A sandbox for one tutorial page. It has its own game state and touches
 * nothing else: not the match behind it, not a party room, not storage.
 */
export class DemoStage extends Stage {
  snapshot: Snapshot;
  lesson: Lesson = { phase: 'watch', caption: '', success: false };
  root: HTMLElement | null = null;
  private state: GameState;

  constructor(private scene: Scene) {
    super();
    this.state = scene.start();
    this.snapshot = this.fresh();
  }

  protected rules(): GameState { return this.state; }
  protected myTurn(): boolean { return this.state.active === 0 && this.state.winner === null; }
  protected override context(): PlayContext { return { ...super.context(), root: this.root ?? document.createElement('div') }; }

  private fresh(): Snapshot {
    return { view: viewOf(this.state), busy: false, selection: null, options: NOTHING, stageCard: null, help: false, log: [] };
  }

  private teach(patch: Partial<Lesson>): void {
    this.lesson = { ...this.lesson, ...patch };
    this.set({});
  }

  private reset(): number {
    this.run++;
    this.root?.querySelector('[data-fx]')?.replaceChildren();
    this.state = this.scene.start();
    this.snapshot = this.fresh();
    return this.run;
  }

  stop(): void { this.run++; }

  /** Plays the demo from the top, then offers a go if the page has one. */
  async watch(): Promise<void> {
    const run = this.reset();
    this.teach({ phase: 'watch', caption: '', success: false });
    for (const beat of this.scene.beats) {
      if (run !== this.run) return;
      if ('say' in beat) this.teach({ caption: beat.say });
      else if ('wait' in beat) await this.pause(beat.wait);
      else if ('tap' in beat) await this.fingertip(beat.tap);
      else if ('pick' in beat) this.select(beat.pick);
      else await this.move(beat.act, run);
    }
    if (run !== this.run) return;
    if (this.scene.turn) {
      await this.pause(700);
      if (run === this.run) this.offer();
    } else this.teach({ phase: 'done' });
  }

  /** Sets the board up again and hands it over. */
  offer(): void {
    if (!this.scene.turn) return;
    this.reset();
    this.teach({ phase: 'try', caption: this.scene.turn.prompt, success: false });
  }

  protected send(action: Action): void {
    const { run } = this;
    void this.move(action, run).then(() => {
      if (run === this.run && this.scene.turn?.moves.includes(action.type)) this.teach({ caption: this.scene.turn.done, success: true });
    });
  }

  private async move(action: Action, run: number): Promise<void> {
    const pre = this.state;
    const { state, events } = applyAction(pre, action);
    this.state = state;
    this.set({ busy: true, selection: null, options: NOTHING });
    // A turn's own draw is not what these lessons are about, so only show drawing where the page is about it.
    const skip = (cue: Cue) => cue.type === 'CARD_DRAWN' && !(cue.player === 0 && this.scene.show.rummage);
    for (const cue of toCues(pre, action, state, events)) {
      if (run !== this.run) return;
      if (!skip(cue)) await this.play([cue], run);
    }
    if (run === this.run) this.settleInput();
  }

  /** Reading time, so it follows the speed button but is not cut short for reduced motion. */
  private pause(ms: number): Promise<void> {
    return new Promise((done) => setTimeout(done, ms / clock.speed));
  }

  private async fingertip(selector: string): Promise<void> {
    const layer = this.root?.querySelector('[data-fx]');
    const r = this.root?.querySelector(selector)?.getBoundingClientRect();
    if (!layer || !r) return;
    const el = document.createElement('div');
    el.className = 'fingertip';
    el.style.left = `${r.left + r.width / 2}px`;
    el.style.top = `${r.top + r.height * 0.55}px`;
    layer.append(el);
    await animate(el, clock.reduced ? { opacity: [0, 1, 1, 0] } : { opacity: [0, 1, 1, 0], scale: [1.7, 1, 0.8, 1.25] }, { duration: 0.52 / clock.speed, times: [0, 0.4, 0.7, 1] });
    el.remove();
  }
}
