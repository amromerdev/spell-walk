import {
  getCard, other, RULES,
  type Action, type GameEvent, type GameState, type PlayerId,
} from '../../engine';
import { turnActions, type BoardView } from './view';

/**
 * Presentation cues. The engine reports what happened as events; these say how
 * the screen should show it. Each cue changes the view a little (applyCue) and
 * has one animation (play.ts). They are played strictly one after another.
 */
export type Cue = CueBody & {
  /** Party games: the seat whose turn or cards this is about. */
  seat?: number;
};

export type CueBody =
  | { type: 'TURN_STARTED'; player: PlayerId; turn: number }
  | { type: 'ACTION_SPENT'; player: PlayerId; amount: number }
  | { type: 'WALK_SPENT'; player: PlayerId }
  | { type: 'WALK_GAINED'; player: PlayerId; amount: number }
  | { type: 'CARD_DRAWN'; player: PlayerId; cardId: string }
  | { type: 'CARD_BURNED'; player: PlayerId; cardId: string }
  /** A card leaves the hand and takes the stage. What it does follows as further cues. */
  | { type: 'CARD_RESOLVED'; player: PlayerId; cardId: string; hand: number; kind: 'creature' | 'building' | 'spell'; lane?: number }
  | { type: 'CREATURE_PLANTED'; player: PlayerId; lane: number; cardId: string }
  | { type: 'BUILDING_RAISED'; player: PlayerId; lane: number; cardId: string }
  /** A building does its work at the start of a turn. What it does follows as further cues. */
  | { type: 'BUILDING_WORKED'; player: PlayerId; lane: number; cardId: string }
  /** The creature cannot attack yet. `fresh` means it was only just planted. */
  | { type: 'ATTACK_WAIT'; player: PlayerId; lane: number; fresh: boolean }
  | { type: 'CREATURE_WALKED'; player: PlayerId; from: number; to: number; shoved: boolean }
  | { type: 'SPARK_USED'; player: PlayerId; lane: number; cardId: string }
  /** One lane's attack. `hits` are creatures hurt in the exchange; `face` is damage to the other gardener. */
  | { type: 'COMBAT_STRIKE'; player: PlayerId; lane: number; amount: number; hits: { player: PlayerId; lane: number; amount: number; blocked?: boolean }[]; face: number }
  | { type: 'CREATURE_HURT'; player: PlayerId; lane: number; amount: number }
  | { type: 'CREATURE_HEALED'; player: PlayerId; lane: number; amount: number }
  | { type: 'CREATURE_BOOSTED'; player: PlayerId; lane: number; amount: number }
  | { type: 'CREATURE_SHIELDED'; player: PlayerId; lane: number }
  | { type: 'SHIELD_BROKEN'; player: PlayerId; lane: number }
  | { type: 'CREATURE_WOKE'; player: PlayerId; lane: number }
  /** A card's own ability goes off. What it does follows as further cues. */
  | { type: 'ABILITY'; player: PlayerId; lane: number; cardId: string; trigger: 'walk' | 'death' | 'walkIn' | 'deathHere' }
  | { type: 'CREATURE_FELL'; player: PlayerId; lane: number; cardId: string }
  | { type: 'GARDENER_HURT'; player: PlayerId; amount: number; reason: 'combat' | 'effect' | 'fatigue' }
  | { type: 'GARDENER_HEALED'; player: PlayerId; amount: number }
  | { type: 'GAME_OVER'; winner: PlayerId | 'draw' };

/**
 * Turns one engine step into cues. `pre` and `action` are null for the opening deal.
 * Actions and walks have no events of their own, so they are read off the state.
 */
export function toCues(
  pre: GameState | null, action: Action | null, post: GameState, events: GameEvent[],
  /** Party games: the seat each event belongs to, in the same order as `events`. */
  seats?: number[],
): Cue[] {
  const cues: Cue[] = [];
  /** Between a turn starting and its first draw, effects come from buildings. */
  let dawn: { player: PlayerId; lane: number } | null = null;
  const actor = pre?.active ?? post.active;
  const mid = action !== null && action.type !== 'endTurn' && pre !== null;

  if (mid) {
    const spent = pre.players[actor].actions - post.players[actor].actions;
    if (spent > 0) cues.push({ type: 'ACTION_SPENT', player: actor, amount: spent });
    if (action.type === 'walk') cues.push({ type: 'WALK_SPENT', player: actor });
  }

  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    const from = cues.length;
    const seat = seats?.[i];
    if (dawn) {
      const works = buildingBehind(post, dawn, e);
      if (works) {
        dawn.lane = works.lane;
        cues.push({ type: 'BUILDING_WORKED', player: dawn.player, ...works });
      }
      // Dawn ends with the turn's own draw. A card drawn by something falling at dawn is not that.
      const early = events[i - 1]?.type === 'triggered';
      if (!early && (e.type === 'cardDrawn' || e.type === 'cardBurned' || e.type === 'playerDamaged')) dawn = null;
    }
    switch (e.type) {
      case 'turnStarted':
        dawn = { player: e.player, lane: -1 };
        cues.push({ type: 'TURN_STARTED', player: e.player, turn: e.turn });
        break;
      case 'cardDrawn': cues.push({ type: 'CARD_DRAWN', player: e.player, cardId: e.cardId }); break;
      case 'cardBurned': cues.push({ type: 'CARD_BURNED', player: e.player, cardId: e.cardId }); break;
      case 'cardPlayed': {
        const kind = getCard(e.cardId).type;
        const hand = action?.type === 'play' ? action.hand : 0;
        cues.push({ type: 'CARD_RESOLVED', player: e.player, cardId: e.cardId, hand, kind, lane: e.lane });
        if (kind === 'creature') {
          cues.push({ type: 'CREATURE_PLANTED', player: e.player, lane: e.lane!, cardId: e.cardId });
          cues.push({ type: 'ATTACK_WAIT', player: e.player, lane: e.lane!, fresh: true });
        } else if (kind === 'building') {
          cues.push({ type: 'BUILDING_RAISED', player: e.player, lane: e.lane!, cardId: e.cardId });
        }
        break;
      }
      case 'sparked': cues.push({ type: 'SPARK_USED', player: e.player, lane: e.lane, cardId: e.cardId }); break;
      case 'moved': cues.push({ type: 'CREATURE_WALKED', player: e.player, from: e.from, to: e.to, shoved: e.shoved }); break;
      case 'attacked': {
        const strike: Extract<Cue, { type: 'COMBAT_STRIKE' }> =
          { type: 'COMBAT_STRIKE', player: e.player, lane: e.lane, amount: e.amount, hits: [], face: 0 };
        for (let next = events[i + 1]; next; next = events[i + 1]) {
          if (next.type === 'creatureDamaged' && next.lane === e.lane && strike.hits.length < 2) {
            strike.hits.push({ player: next.player, lane: next.lane, amount: next.amount });
          } else if (next.type === 'shieldBroken' && next.lane === e.lane && strike.hits.length < 2) {
            strike.hits.push({ player: next.player, lane: next.lane, amount: 0, blocked: true });
          } else if (next.type === 'playerDamaged' && next.reason === 'combat' && !e.blocked && strike.face === 0) {
            strike.face = next.amount;
          } else break;
          i++;
        }
        cues.push(strike);
        break;
      }
      case 'creatureDamaged': cues.push({ type: 'CREATURE_HURT', player: e.player, lane: e.lane, amount: e.amount }); break;
      case 'creatureHealed': cues.push({ type: 'CREATURE_HEALED', player: e.player, lane: e.lane, amount: e.amount }); break;
      case 'creatureBoosted': cues.push({ type: 'CREATURE_BOOSTED', player: e.player, lane: e.lane, amount: e.amount }); break;
      case 'creatureDrowsy': cues.push({ type: 'ATTACK_WAIT', player: e.player, lane: e.lane, fresh: false }); break;
      case 'creatureShielded': cues.push({ type: 'CREATURE_SHIELDED', player: e.player, lane: e.lane }); break;
      case 'shieldBroken': cues.push({ type: 'SHIELD_BROKEN', player: e.player, lane: e.lane }); break;
      case 'creatureWoke': cues.push({ type: 'CREATURE_WOKE', player: e.player, lane: e.lane }); break;
      case 'triggered': cues.push({ type: 'ABILITY', player: e.player, lane: e.lane, cardId: e.cardId, trigger: e.trigger }); break;
      case 'creatureDied': cues.push({ type: 'CREATURE_FELL', player: e.player, lane: e.lane, cardId: e.cardId }); break;
      case 'playerDamaged': cues.push({ type: 'GARDENER_HURT', player: e.player, amount: e.amount, reason: e.reason }); break;
      case 'playerHealed': cues.push({ type: 'GARDENER_HEALED', player: e.player, amount: e.amount }); break;
      case 'gameOver': cues.push({ type: 'GAME_OVER', winner: e.winner }); break;
    }
    if (seat !== undefined) for (const cue of cues.slice(from)) cue.seat = seat;
  }

  if (mid) {
    const before = pre.players[actor].walks - (action.type === 'walk' ? 1 : 0);
    const gained = post.players[actor].walks - before;
    if (gained > 0) {
      const over = cues.findIndex((c) => c.type === 'GAME_OVER');
      cues.splice(over < 0 ? cues.length : over, 0, { type: 'WALK_GAINED', player: actor, amount: gained });
    }
  }
  return cues;
}

/** The building that caused an event at the start of a turn, if one did. */
function buildingBehind(state: GameState, dawn: { player: PlayerId; lane: number }, e: GameEvent): { lane: number; cardId: string } | null {
  // At dawn buildings heal their own side and hurt the other. Anything else is a creature's last words.
  if (e.type !== 'creatureHealed' && e.type !== 'playerHealed' && e.type !== 'creatureDamaged' && e.type !== 'shieldBroken') return null;
  const works = e.type === 'creatureHealed' || e.type === 'playerHealed' ? e.player === dawn.player
    : e.player !== dawn.player;
  if (!works) return null;
  const { lanes } = state.players[dawn.player];
  // Buildings work from left to right, and each one here has a single effect.
  const lane = 'lane' in e ? e.lane : lanes.findIndex((l, i) => {
    const card = l.building ? getCard(l.building) : null;
    return i > dawn.lane && card?.effects.some((x) => x.op === 'healPlayer');
  });
  const cardId = lanes[lane]?.building;
  return cardId ? { lane, cardId } : null;
}

/** Moves the view forward by one cue. Pure: returns a new view. */
export function applyCue(previous: BoardView, cue: Cue): BoardView {
  const view = structuredClone(previous);
  const side = 'player' in cue ? view.sides[cue.player] : view.sides[0];
  const creature = 'lane' in cue && cue.lane !== undefined ? side.lanes[cue.lane]!.creature : null;
  // In a party game a side may be showing a different teammate's cards from the one this cue is about.
  const count = cue.seat === undefined ? undefined : view.seats?.[cue.seat];
  const shown = count === undefined || side.seat === cue.seat;
  switch (cue.type) {
    case 'TURN_STARTED': {
      if (cue.seat !== undefined && count) {
        view.seat = cue.seat;
        if (side.follow && !shown) {
          side.seat = cue.seat;
          side.deck = count.deck;
          side.hand = Array.from({ length: count.hand }, () => ({ key: view.nextKey++, id: '' }));
        }
      }
      // The gardener who just finished has their creatures wake up.
      for (const lane of view.sides[other(cue.player)].lanes) {
        if (lane.creature) Object.assign(lane.creature, { drowsy: false, sparked: false, boost: 0 });
      }
      view.active = cue.player;
      view.turn = cue.turn;
      side.actions = side.actionsMax = turnActions(cue.turn);
      side.walks = RULES.walksPerTurn;
      break;
    }
    case 'ACTION_SPENT': side.actions -= cue.amount; break;
    case 'WALK_SPENT': side.walks -= 1; break;
    case 'WALK_GAINED': side.walks += cue.amount; break;
    case 'CARD_DRAWN':
      if (count) { count.deck -= 1; count.hand += 1; }
      if (shown) { side.deck -= 1; side.hand.push({ key: view.nextKey++, id: cue.cardId }); }
      break;
    case 'CARD_BURNED':
      if (count) count.deck -= 1;
      if (shown) side.deck -= 1;
      break;
    case 'CARD_RESOLVED':
      if (count) count.hand -= 1;
      if (shown) side.hand.splice(cue.hand, 1);
      break;
    case 'CREATURE_PLANTED':
      side.lanes[cue.lane]!.creature =
        { uid: view.nextUid++, cardId: cue.cardId, damage: 0, boost: 0, drowsy: true, sparked: false, shield: false };
      break;
    case 'BUILDING_RAISED': side.lanes[cue.lane]!.building = cue.cardId; break;
    case 'BUILDING_WORKED': break;
    case 'ATTACK_WAIT': if (creature) creature.drowsy = true; break;
    case 'CREATURE_WALKED': {
      const a = side.lanes[cue.from]!;
      const b = side.lanes[cue.to]!;
      [a.creature, b.creature] = [b.creature, a.creature];
      break;
    }
    case 'SPARK_USED': if (creature) creature.sparked = true; break;
    case 'COMBAT_STRIKE':
      for (const hit of cue.hits) {
        const struck = view.sides[hit.player].lanes[hit.lane]!.creature;
        if (struck && hit.blocked) struck.shield = false;
        else if (struck) struck.damage += hit.amount;
      }
      view.sides[other(cue.player)].health -= cue.face;
      break;
    case 'CREATURE_HURT': if (creature) creature.damage += cue.amount; break;
    case 'CREATURE_HEALED': if (creature) creature.damage -= cue.amount; break;
    case 'CREATURE_BOOSTED': if (creature) creature.boost += cue.amount; break;
    case 'CREATURE_SHIELDED': if (creature) creature.shield = true; break;
    case 'SHIELD_BROKEN': if (creature) creature.shield = false; break;
    case 'CREATURE_WOKE': if (creature) creature.drowsy = false; break;
    case 'ABILITY': break;
    case 'CREATURE_FELL': side.lanes[cue.lane]!.creature = null; break;
    case 'GARDENER_HURT': side.health -= cue.amount; break;
    case 'GARDENER_HEALED': side.health += cue.amount; break;
    case 'GAME_OVER': view.winner = cue.winner; break;
  }
  return view;
}
