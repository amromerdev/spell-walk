import { audio } from '../../audio/manager';
import { isSfx } from '../../audio/sfx';
import { animate, type DOMKeyframesDefinition, type Easing } from 'motion/react';
import { other, type PlayerId } from '../../engine';
import { starClip } from '../lino';
import { clock } from './clock';
import type { Cue } from './cues';
import type { BoardView } from './view';

/** What a cue's animation may do to the screen. Supplied by the stage. */
export interface PlayContext {
  view(): BoardView;
  /** Applies the cue to the view and redraws at once, so the next line can measure the result. */
  commit(cue: Cue): void;
  setStageCard(card: { cardId: string; owner: PlayerId; seat?: number } | null): void;
  /** What to announce when this turn starts. */
  turnTitle(cue: Extract<Cue, { type: 'TURN_STARTED' }>): string;
  /** Is this card already known to the person watching, because they just played it? */
  isMine(cue: Cue & { player: PlayerId }): boolean;
  /** Where to look for pieces. Left out for a live match; a tutorial demo passes its own box. */
  root?: ParentNode;
  /** Which stinger to play when a match ends. */
  won(winner: PlayerId | 'draw'): boolean;
}

type Point = { x: number; y: number };
type El = HTMLElement | null | undefined;

const rectOf = (el: El): DOMRect | null => el?.getBoundingClientRect() ?? null;
const mid = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const uidAt = (view: BoardView, player: PlayerId, index: number) => view.sides[player].lanes[index]?.creature?.uid;

const SNAP: Easing = [0.2, 0.8, 0.2, 1];
const BACK: Easing = [0.3, 1.5, 0.5, 1];

/** Movement. Under reduced motion it is skipped and the piece is simply where it ends up. */
async function move(el: El, frames: DOMKeyframesDefinition, ms: number, ease: Easing | Easing[] = 'easeOut', times?: number[]): Promise<void> {
  if (!el || clock.reduced) return;
  await animate(el, frames, { duration: clock.s(ms), ease, times });
}

/** Opacity only, so it is safe under reduced motion. */
async function fade(el: El, opacity: number[], ms: number): Promise<void> {
  if (!el) return;
  await animate(el, { opacity }, { duration: clock.s(ms), ease: 'linear' });
}

function flash(el: El): void {
  if (!el) return;
  el.classList.add('is-hit');
  setTimeout(() => el.classList.remove('is-hit'), 150);
}

const ABILITY_NAME = { walk: 'On walk!', walkIn: 'Walk-in!', death: 'On death!', deathHere: 'Death here!' } as const;

let burstCount = 0;

/** Looks past any tutorial demo, which has pieces with the same names as the live board. */
const live = (selector: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>(selector)].find((el) => !el.closest('[data-tutorial]')) ?? null;

/** Finders and one-off effects for one board. Effects are drawn straight into that board's fx layer. */
function kit(root?: ParentNode) {
  const q = (selector: string): HTMLElement | null => (root ? root.querySelector<HTMLElement>(selector) : live(selector));
  const lane = (player: PlayerId, index: number) => q(`[data-lane="${player}:${index}"]`);
  const body = (uid: number | undefined) => (uid === undefined ? null : q(`[data-token="${uid}"] [data-token-body]`));
  const tokenPart = (uid: number | undefined, part: string) => (uid === undefined ? null : q(`[data-token="${uid}"] [data-${part}]`));

  function spawn(className: string, at: Point): HTMLElement | null {
    const layer = q('[data-fx]');
    if (!layer) return null;
    const el = document.createElement('div');
    el.className = className;
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y}px`;
    layer.append(el);
    return el;
  }

  function floater(at: Point | null, text: string, tone: 'harm' | 'good' | 'lantern' | 'sleep'): void {
    if (!at) return;
    const el = spawn(`floater ${tone}`, at);
    if (!el) return;
    el.textContent = text;
    if (/[a-z]/i.test(text)) el.classList.add('word');
    // Keep it on the screen when it starts near an edge.
    const half = el.offsetWidth / 2 + 6;
    el.style.left = `${Math.min(Math.max(at.x, half), window.innerWidth - half)}px`;
    const frames: DOMKeyframesDefinition = clock.reduced
      ? { opacity: [0, 1, 1, 0] }
      : { opacity: [0, 1, 1, 0], y: [6, -8, -22, -40], scale: [0.5, 1.2, 1, 1] };
    void animate(el, frames, { duration: clock.s(950), times: [0, 0.14, 0.7, 1], ease: 'easeOut' }).then(() => el.remove());
  }

  function burst(at: Point | null, tone: 'hit' | 'spark' | 'spell', size = 96): void {
    if (!at) return;
    const el = spawn(`burst ${tone}`, at);
    if (!el) return;
    el.style.width = el.style.height = `${size}px`;
    el.style.margin = `${-size / 2}px`;
    el.style.clipPath = starClip(++burstCount);
    const turn = (burstCount * 47) % 360;
    const frames: DOMKeyframesDefinition = clock.reduced
      ? { opacity: [0.9, 0] }
      : { opacity: [1, 1, 0], scale: [0.25, 1.1, 1.3], rotate: [turn, turn + 18, turn + 26] };
    void animate(el, frames, { duration: clock.s(300), ease: 'easeOut' }).then(() => el.remove());
  }

  function dust(at: Point | null, width: number): void {
    if (!at || clock.reduced) return;
    const el = spawn('dust', at);
    if (!el) return;
    el.style.width = `${width}px`;
    el.style.marginLeft = `${-width / 2}px`;
    void animate(el, { opacity: [0.9, 0], scaleX: [0.35, 1.25], scaleY: [0.5, 1.1] }, { duration: clock.s(420), ease: 'easeOut' })
      .then(() => el.remove());
  }


  async function banner(text: string, mine: boolean): Promise<void> {
    const field = rectOf(q('[data-field]'));
    if (!field) return;
    const el = spawn(`banner ${mine ? 'mine' : 'rival'}`, mid(field));
    if (!el) return;
    el.textContent = text;
    const frames: DOMKeyframesDefinition = clock.reduced
      ? { opacity: [0, 1, 1, 0] }
      : { opacity: [0, 1, 1, 0], x: [-46, 0, 0, 46], scale: [0.9, 1, 1, 0.96] };
    await animate(el, frames, { duration: clock.s(900), times: [0, 0.2, 0.72, 1], ease: 'easeOut' });
    el.remove();
  }

  function gardenerHit(player: PlayerId, text: string): void {
    const badge = q(`[data-health="${player}"]`);
    const r = rectOf(badge);
    floater(r && { x: r.right + 26, y: mid(r).y }, text, 'harm');
    void move(badge, { x: [0, -5, 5, -3, 0], scale: [1, 1.18, 1] }, 260);
    void fade(q(`[data-hurt="${player}"]`), [0, 0.75, 0], 420);
    if (player === 0) void move(q('[data-field]'), { x: [0, -4, 4, -2, 0] }, 220);
  }

  return { q, lane, body, tokenPart, floater, burst, dust, banner, gardenerHit };
}

// ---------------------------------------------------------------- the cues

/** Plays one cue to the end. The stage awaits this before starting the next. */
export async function playCue(cue: Cue, ctx: PlayContext): Promise<void> {
  const { q, lane, body, tokenPart, floater, burst, dust, banner, gardenerHit } = kit(ctx.root);
  switch (cue.type) {
    case 'TURN_STARTED': {
      ctx.commit(cue);
      audio.play('turn');
      void banner(ctx.turnTitle(cue), cue.player === 0);
      await clock.wait(560);
      break;
    }

    case 'ACTION_SPENT': {
      ctx.commit(cue);
      audio.play('spend');
      void move(q(`[data-pips="${cue.player}"]`), { scale: [1, 1.3, 1] }, 260);
      break;
    }

    case 'WALK_SPENT': ctx.commit(cue); break;

    case 'WALK_GAINED': {
      ctx.commit(cue);
      audio.play('walkGained');
      const el = q(`[data-walks="${cue.player}"]`);
      const r = rectOf(el);
      void move(el, { scale: [1, 1.5, 1] }, 320);
      floater(r && { x: mid(r).x, y: r.top - 8 }, '+1 walk', 'lantern');
      await clock.wait(220);
      break;
    }

    case 'CARD_DRAWN': {
      const deckEl = q(`[data-deck="${cue.player}"]`);
      const deck = rectOf(deckEl);
      const before = ctx.view().nextKey;
      ctx.commit(cue);
      audio.play('draw');
      // In a team game this may be a teammate's card, which this screen only counts.
      const key = ctx.view().nextKey > before ? ctx.view().sides[cue.player].hand.at(-1)?.key : undefined;
      if (key === undefined) {
        await clock.wait(60);
        break;
      }
      const el = q(`[data-card="${key}"] [data-flight]`);
      const landed = rectOf(el);
      if (deck && landed) {
        const a = mid(deck);
        const b = mid(landed);
        void move(el, { x: [a.x - b.x, 0], y: [a.y - b.y, 0], scale: [0.35, 1], rotate: [cue.player === 0 ? -22 : 22, 0], opacity: [0, 1, 1] }, 380, SNAP);
      }
      void move(deckEl, { scale: [1, 0.86, 1] }, 200);
      await clock.wait(140);
      break;
    }

    case 'CARD_BURNED': {
      const r = rectOf(q(`[data-deck="${cue.player}"]`));
      ctx.commit(cue);
      audio.play('burn');
      floater(r && { x: mid(r).x, y: r.top - 6 }, 'Hand full', 'harm');
      await clock.wait(320);
      break;
    }

    case 'CARD_RESOLVED': {
      const mine = ctx.isMine(cue);
      const side = ctx.view().sides[cue.player];
      const key = cue.seat === undefined || cue.seat === side.seat ? side.hand[cue.hand]?.key : undefined;
      const source = rectOf(q(`[data-card="${key}"] [data-flight]`)) ?? rectOf(q(`[data-hand="${cue.player}"]`) ?? q(`[data-bar="${cue.player}"]`));
      ctx.setStageCard({ cardId: cue.cardId, owner: cue.player, seat: cue.seat });
      audio.play('play');
      ctx.commit(cue);
      const el = q('[data-stage-card]');
      const home = rectOf(el);
      if (el && home && source) {
        const a = mid(source);
        const b = mid(home);
        if (clock.reduced) await fade(el, [0, 1], 160);
        else {
          await animate(el, {
            x: [a.x - b.x, 0], y: [a.y - b.y, 0], scale: [source.width / home.width, 1],
            rotate: [mine ? -6 : 8, 0], opacity: [mine ? 1 : 0.3, 1],
          }, { duration: clock.s(mine ? 250 : 340), ease: SNAP });
        }
        // Long enough to read what the rival played; your own card you already know.
        await clock.wait(mine ? (cue.kind === 'spell' ? 380 : 110) : 780);
        const target = cue.kind !== 'spell' && cue.lane !== undefined ? rectOf(lane(cue.player, cue.lane)) : null;
        if (target && !clock.reduced) {
          const c = mid(target);
          await animate(el, { x: c.x - b.x, y: c.y - b.y, scale: Math.min(0.55, target.width / home.width), opacity: [1, 1, 0.2] },
            { duration: clock.s(250), ease: 'easeIn' });
        } else {
          if (cue.kind === 'spell') {
            burst(b, 'spell', home.width * 1.5);
            audio.play(isSfx(cue.cardId) ? cue.cardId : 'spell');
          }
          if (clock.reduced) await fade(el, [1, 0], 160);
          else await animate(el, { scale: 1.14, opacity: 0 }, { duration: clock.s(230), ease: 'easeOut' });
        }
      }
      ctx.setStageCard(null);
      break;
    }

    case 'CREATURE_PLANTED': {
      ctx.commit(cue);
      const uid = uidAt(ctx.view(), cue.player, cue.lane);
      const el = body(uid);
      const plot = rectOf(lane(cue.player, cue.lane));
      const stamp = rectOf(tokenPart(uid, 'stamp'));
      audio.play('plant', clock.s(150));
      if (stamp) setTimeout(() => dust({ x: mid(stamp).x, y: stamp.bottom }, stamp.width * 1.5), clock.ms(160));
      await move(el, {
        y: [-(plot?.height ?? 120) * 0.5, 0, 0, 0], opacity: [0, 1, 1, 1],
        scaleX: [0.9, 1.18, 0.96, 1], scaleY: [1.14, 0.8, 1.06, 1],
      }, 360, ['easeIn', 'easeOut', 'easeOut'], [0, 0.45, 0.72, 1]);
      // Planting is only ever on home soil, so the bonus always shows here.
      const atk = tokenPart(uid, 'atk');
      const r = rectOf(atk);
      void move(atk, { scale: [1, 1.55, 1] }, 340, BACK);
      floater(r && { x: mid(r).x, y: r.top - 4 }, '+1 home', 'lantern');
      await clock.wait(clock.reduced ? 260 : 200);
      break;
    }

    case 'BUILDING_WORKED': {
      ctx.commit(cue);
      const el = q(`[data-lane="${cue.player}:${cue.lane}"] [data-building]`);
      const r = rectOf(el);
      audio.play(cue.cardId);
      burst(r && mid(r), 'spark', 54);
      await move(el, { scale: [1, 1.35, 1], rotate: [0, -5, 5, 0] }, 300);
      await clock.wait(clock.reduced ? 200 : 40);
      break;
    }

    case 'BUILDING_RAISED': {
      ctx.commit(cue);
      audio.play('build');
      const el = q(`[data-lane="${cue.player}:${cue.lane}"] [data-building]`);
      const r = rectOf(el);
      dust(r && { x: mid(r).x, y: r.bottom }, 70);
      await move(el, { y: [18, 0], scale: [0.4, 1.2, 1], opacity: [0, 1, 1] }, 340, BACK);
      await clock.wait(clock.reduced ? 260 : 140);
      break;
    }

    case 'ATTACK_WAIT': {
      ctx.commit(cue);
      const uid = uidAt(ctx.view(), cue.player, cue.lane);
      audio.play('sleep');
      void move(tokenPart(uid, 'zz'), { scale: [0, 1.4, 1], rotate: [-40, 10, 0] }, 380, BACK);
      if (!cue.fresh) {
        const r = rectOf(body(uid));
        flash(body(uid));
        floater(r && { x: mid(r).x, y: r.top + r.height * 0.3 }, 'Drowsy', 'sleep');
      }
      await clock.wait(cue.fresh ? 160 : 300);
      break;
    }

    case 'CREATURE_WALKED': {
      const side = ctx.view().sides[cue.player];
      const walkers = [side.lanes[cue.from]?.creature?.uid, side.lanes[cue.to]?.creature?.uid]
        .filter((uid): uid is number => uid !== undefined);
      // First, Last, Invert, Play: measure, let the board change, then slide from the old place.
      audio.play(cue.shoved ? 'shove' : 'walk');
      const first = new Map(walkers.map((uid) => [uid, rectOf(body(uid))]));
      ctx.commit(cue);
      await Promise.all(walkers.map((uid) => {
        const from = first.get(uid);
        const to = rectOf(body(uid));
        if (!from || !to) return undefined;
        const dx = from.left - to.left;
        const dy = from.top - to.top;
        void move(body(uid), cue.shoved ? { rotate: [dx > 0 ? 10 : -10, 0] } : { y: [0, -to.height * 0.1, 0], rotate: [0, dx > 0 ? -5 : 5, 0] }, cue.shoved ? 240 : 320);
        return move(q(`[data-token="${uid}"]`), { x: [dx, 0], y: [dy, 0] }, cue.shoved ? 240 : 320, SNAP);
      }));
      if (clock.reduced) await clock.wait(200);
      break;
    }

    case 'SPARK_USED': {
      const el = body(uidAt(ctx.view(), cue.player, cue.lane));
      const r = rectOf(el);
      ctx.commit(cue);
      audio.play('spark');
      burst(r && { x: mid(r).x, y: r.top + r.height * 0.38 }, 'spark', (r?.width ?? 80) * 1.7);
      await move(el, { scale: [1, 1.2, 1], rotate: [0, -6, 6, 0] }, 380);
      await clock.wait(clock.reduced ? 260 : 60);
      break;
    }

    case 'COMBAT_STRIKE': {
      const foe = other(cue.player);
      const dir = cue.player === 0 ? -1 : 1; // which way is "forward" on screen
      const view = ctx.view();
      const attacker = body(uidAt(view, cue.player, cue.lane));
      const defender = body(uidAt(view, foe, cue.lane));
      const from = rectOf(tokenPart(uidAt(view, cue.player, cue.lane), 'stamp'));
      const to = rectOf(tokenPart(uidAt(view, foe, cue.lane), 'stamp'));
      const far = rectOf(lane(foe, cue.lane));
      // The table narrows as it goes back, so a lunge leans sideways and changes size a little too.
      let reach = 40;
      let slide = 0;
      let grow = 1;
      let impact: Point | null = null;
      if (from && to) {
        // Feet to feet is the distance between them. Stop just short, so both can still be seen.
        const gap = Math.abs(to.bottom - from.bottom);
        reach = Math.max(14, gap - Math.min(from.height, to.height) * 0.42);
        slide = (mid(to).x - mid(from).x) * (reach / Math.max(gap, 1));
        grow = 1 + (to.width / from.width - 1) * (reach / Math.max(gap, 1));
        impact = { x: mid(to).x, y: mid(to).y + (dir < 0 ? to.height * 0.2 : -to.height * 0.1) };
      } else if (from && far) {
        reach = Math.abs(mid(far).y - mid(from).y) * 0.8;
        slide = (mid(far).x - mid(from).x) * 0.8;
        grow = 1 + (far.width / (rectOf(lane(cue.player, cue.lane))?.width ?? far.width) - 1) * 0.8;
        impact = { x: mid(from).x + slide, y: mid(from).y + dir * reach };
      }
      // Anticipation, then the lunge.
      audio.play('lunge', clock.s(70));
      await move(attacker, { y: -dir * 11, scaleY: 0.9, scaleX: 1.06 }, 130, 'easeOut');
      await move(attacker, { x: slide, y: dir * reach, scaleY: 1.08 * grow, scaleX: 0.96 * grow }, 95, 'easeIn');
      // Impact: numbers change, everything holds still for a moment.
      ctx.commit(cue);
      audio.play(cue.face > 0 ? 'gardener' : 'impact');
      burst(impact, 'hit', (from?.width ?? 80) * 1.4);
      for (const hit of cue.hits) {
        const struck = hit.player === cue.player ? attacker : defender;
        const r = hit.player === cue.player ? from : to;
        if (hit.player !== cue.player) flash(struck);
        floater(r && { x: mid(r).x, y: mid(r).y }, hit.blocked ? 'Blocked' : `-${hit.amount}`, hit.blocked ? 'sleep' : 'harm');
        if (hit.blocked) audio.play('shieldBreak');
      }
      if (cue.face > 0) gardenerHit(foe, `-${cue.face}`);
      await new Promise((done) => setTimeout(done, clock.hitStop()));
      // Recoil.
      void move(defender, { y: [0, dir * 10, 0], rotate: [0, dir * 3, 0] }, 220);
      await move(attacker, { x: 0, y: 0, scaleY: 1, scaleX: 1 }, 240, BACK);
      await clock.wait(clock.reduced ? 320 : 70);
      break;
    }

    case 'CREATURE_HURT': {
      const el = body(uidAt(ctx.view(), cue.player, cue.lane));
      const r = rectOf(el);
      ctx.commit(cue);
      audio.play('hurt');
      flash(el);
      burst(r && { x: mid(r).x, y: r.top + r.height * 0.38 }, 'hit', (r?.width ?? 80) * 1.1);
      floater(r && { x: mid(r).x, y: r.top + r.height * 0.38 }, `-${cue.amount}`, 'harm');
      void move(el, { x: [0, -6, 6, -3, 0] }, 240);
      await clock.wait(280);
      break;
    }

    case 'CREATURE_HEALED':
    case 'CREATURE_BOOSTED': {
      const uid = uidAt(ctx.view(), cue.player, cue.lane);
      const part = tokenPart(uid, cue.type === 'CREATURE_HEALED' ? 'hp' : 'atk');
      const r = rectOf(part);
      ctx.commit(cue);
      audio.play(cue.type === 'CREATURE_HEALED' ? 'heal' : 'boost');
      void move(part, { scale: [1, 1.5, 1] }, 320, BACK);
      floater(r && { x: mid(r).x, y: r.top - 4 }, cue.type === 'CREATURE_HEALED' ? `+${cue.amount}` : `+${cue.amount} attack`, cue.type === 'CREATURE_HEALED' ? 'good' : 'lantern');
      await clock.wait(220);
      break;
    }

    case 'CREATURE_SHIELDED':
    case 'SHIELD_BROKEN':
    case 'CREATURE_WOKE': {
      const uid = uidAt(ctx.view(), cue.player, cue.lane);
      const r = rectOf(tokenPart(uid, 'stamp'));
      const at = r && { x: mid(r).x, y: r.top + r.height * 0.3 };
      ctx.commit(cue);
      if (cue.type === 'CREATURE_SHIELDED') {
        audio.play('shield');
        void move(tokenPart(uid, 'shield'), { scale: [0.4, 1.12, 1], opacity: [0, 1, 1] }, 340, BACK);
        floater(at, 'Shield', 'sleep');
      } else if (cue.type === 'SHIELD_BROKEN') {
        audio.play('shieldBreak');
        burst(at, 'hit', (r?.width ?? 80) * 1.1);
        floater(at, 'Blocked', 'sleep');
      } else {
        audio.play('boost');
        void move(body(uid), { y: [0, -(r?.height ?? 60) * 0.12, 0], scaleY: [0.94, 1.08, 1] }, 340);
        floater(at, 'Awake', 'lantern');
      }
      await clock.wait(280);
      break;
    }

    case 'ABILITY': {
      ctx.commit(cue);
      const building = cue.trigger === 'walkIn' || cue.trigger === 'deathHere';
      const el = building ? q(`[data-lane="${cue.player}:${cue.lane}"] [data-building]`) : body(uidAt(ctx.view(), cue.player, cue.lane));
      const r = rectOf(el) ?? rectOf(lane(cue.player, cue.lane));
      audio.play(building ? 'gate' : 'spark');
      burst(r && { x: mid(r).x, y: r.top + r.height * 0.4 }, 'spark', building ? 60 : (r?.width ?? 80) * 1.3);
      floater(r && { x: mid(r).x, y: r.top }, ABILITY_NAME[cue.trigger], 'lantern');
      await move(el, { scale: [1, 1.18, 1] }, 260);
      await clock.wait(clock.reduced ? 260 : 120);
      break;
    }

    case 'CREATURE_FELL': {
      audio.play('fall');
      const el = body(uidAt(ctx.view(), cue.player, cue.lane));
      if (clock.reduced) await fade(el, [1, 0], 200);
      else if (el) await animate(el, { rotate: cue.player === 0 ? -14 : 14, y: 16, scale: 0.82, opacity: 0 }, { duration: clock.s(300), ease: 'easeIn' });
      ctx.commit(cue);
      await clock.wait(60);
      break;
    }

    case 'GARDENER_HURT': {
      ctx.commit(cue);
      audio.play('gardener');
      gardenerHit(cue.player, cue.reason === 'fatigue' ? `-${cue.amount} empty deck` : `-${cue.amount}`);
      await clock.wait(320);
      break;
    }

    case 'GARDENER_HEALED': {
      ctx.commit(cue);
      audio.play('heal');
      const badge = q(`[data-health="${cue.player}"]`);
      const r = rectOf(badge);
      void move(badge, { scale: [1, 1.22, 1] }, 300, BACK);
      floater(r && { x: r.right + 22, y: mid(r).y }, `+${cue.amount}`, 'good');
      await clock.wait(260);
      break;
    }

    case 'GAME_OVER': {
      await clock.wait(380);
      audio.play(ctx.won(cue.winner) ? 'victory' : 'defeat');
      ctx.commit(cue);
      break;
    }
  }
}
