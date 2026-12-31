import { getCard, getCreature, starterDeck } from './cards';
import { shuffle } from './rng';
import { RULES, TERRAINS } from './rules';
import type {
  Action, Creature, Effect, GameEvent, GameState, Lane, PlayerId, PlayerState, Result, TargetKind, Who,
} from './types';

export class IllegalAction extends Error {}

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

// ---------------------------------------------------------------- setup

export interface GameOptions {
  seed: number;
  decks?: [string[], string[]];
  first?: PlayerId;
  /** Starting and maximum health, for modes other than 1v1. */
  maxHealth?: number;
}

export function createGame({ seed, decks, first = 0, maxHealth }: GameOptions): Result {
  let rng = seed | 0;
  const makePlayer = (id: PlayerId): PlayerState => {
    const deck = shuffle(decks?.[id] ?? starterDeck(), rng);
    const terrain = shuffle(TERRAINS, deck.seed);
    rng = terrain.seed;
    return {
      health: maxHealth ?? RULES.maxHealth, actions: 0, walks: 0, fatigue: 1,
      deck: deck.items, hand: [], discard: [],
      lanes: terrain.items.map((t) => ({ terrain: t, creature: null, building: null })),
    };
  };
  const players: [PlayerState, PlayerState] = [makePlayer(0), makePlayer(1)];
  const state: GameState = { rng, turn: 0, active: first, nextUid: 1, winner: null, players };
  if (maxHealth !== undefined) state.maxHealth = maxHealth;
  const events: GameEvent[] = [];
  draw(state, events, first, RULES.openingHand);
  draw(state, events, other(first), RULES.openingHand + RULES.secondPlayerBonus);
  startTurn(state, events, first);
  return { state, events };
}

// ---------------------------------------------------------------- queries

const auraOf = (lane: Lane) => {
  const card = lane.building ? getCard(lane.building) : null;
  return card?.type === 'building' ? card.aura : undefined;
};

/** Current attack of the creature in a lane, with home soil, buildings on both sides of the path, and boosts. */
export function attackOf(lane: Lane, opposite: Lane): number {
  if (!lane.creature) return 0;
  const card = getCreature(lane.creature.cardId);
  const aura = (auraOf(lane)?.attack ?? 0) + (auraOf(opposite)?.opposite ?? 0);
  const home = card.terrain === lane.terrain ? RULES.homeAttack : 0;
  return Math.max(0, card.attack + home + aura + lane.creature.boost);
}

export function healthOf(creature: Creature): number {
  return getCreature(creature.cardId).health - creature.damage;
}

export function canSpark(lane: Lane): boolean {
  return !!lane.creature && !lane.creature.drowsy && !lane.creature.sparked && getCreature(lane.creature.cardId).effects.length > 0;
}

function targetLanes(state: GameState, player: PlayerId, kind: TargetKind): number[] {
  const side = state.players[kind === 'ally' ? player : other(player)];
  return side.lanes.flatMap((l, i) => (l.creature ? [i] : []));
}

export function legalActions(state: GameState): Action[] {
  if (state.winner !== null) return [];
  const me = state.players[state.active];
  const actions: Action[] = [];

  me.hand.forEach((id, hand) => {
    const card = getCard(id);
    if (card.cost > me.actions) return;
    if (card.type === 'creature') {
      me.lanes.forEach((l, lane) => {
        if (l.terrain === card.terrain) actions.push({ type: 'play', hand, lane });
      });
    } else if (card.type === 'building') {
      me.lanes.forEach((_, lane) => actions.push({ type: 'play', hand, lane }));
    } else if (card.target === 'none') {
      actions.push({ type: 'play', hand });
    } else {
      for (const lane of targetLanes(state, state.active, card.target)) actions.push({ type: 'play', hand, lane });
    }
  });

  me.lanes.forEach((l, lane) => {
    if (!l.creature) return;
    if (canSpark(l)) {
      const { target } = getCreature(l.creature.cardId);
      if (target === 'none') actions.push({ type: 'spark', lane });
      else for (const t of targetLanes(state, state.active, target)) actions.push({ type: 'spark', lane, target: t });
    }
    if (me.walks > 0) {
      for (const to of [lane - 1, lane + 1]) {
        if (me.lanes[to]) actions.push({ type: 'walk', from: lane, to });
      }
    }
  });

  if (me.actions >= RULES.rummageCost && me.deck.length > 0) actions.push({ type: 'rummage' });
  actions.push({ type: 'endTurn' });
  return actions;
}

const sameAction = (a: Action, b: Action): boolean => {
  if (a.type === 'play' && b.type === 'play') return a.hand === b.hand && a.lane === b.lane;
  if (a.type === 'spark' && b.type === 'spark') return a.lane === b.lane && a.target === b.target;
  if (a.type === 'walk' && b.type === 'walk') return a.from === b.from && a.to === b.to;
  return a.type === b.type;
};

export const isLegal = (state: GameState, action: Action): boolean =>
  legalActions(state).some((a) => sameAction(a, action));

// ---------------------------------------------------------------- applying actions

/** Pure: never changes the state passed in. Throws IllegalAction for a move the rules forbid. */
export function applyAction(previous: GameState, action: Action): Result {
  if (!isLegal(previous, action)) throw new IllegalAction(JSON.stringify(action));
  const state = cloneState(previous);
  const events: GameEvent[] = [];
  const player = state.active;
  const me = state.players[player];

  switch (action.type) {
    case 'play': {
      const id = me.hand.splice(action.hand, 1)[0]!;
      const card = getCard(id);
      me.actions -= card.cost;
      events.push({ type: 'cardPlayed', player, cardId: id, lane: action.lane });
      if (card.type === 'creature') {
        const lane = me.lanes[action.lane!]!;
        if (lane.creature) me.discard.push(lane.creature.cardId);
        lane.creature = { uid: state.nextUid++, cardId: id, damage: 0, boost: 0, drowsy: true, sparked: false, shield: false };
      } else if (card.type === 'building') {
        const lane = me.lanes[action.lane!]!;
        if (lane.building) me.discard.push(lane.building);
        lane.building = id;
      } else {
        me.discard.push(id);
        runEffects(state, events, player, card.effects, { chosen: action.lane, side: card.target });
      }
      break;
    }
    case 'spark': {
      const creature = me.lanes[action.lane]!.creature!;
      const card = getCreature(creature.cardId);
      creature.sparked = true;
      events.push({ type: 'sparked', player, lane: action.lane, cardId: card.id });
      runEffects(state, events, player, card.effects, { source: action.lane, chosen: action.target, side: card.target });
      break;
    }
    case 'walk': {
      me.walks--;
      moveCreature(state, events, player, action.from, action.to, false);
      arrive(state, events, player, action.to);
      break;
    }
    case 'rummage': {
      me.actions -= RULES.rummageCost;
      draw(state, events, player, 1);
      break;
    }
    case 'endTurn': {
      combat(state, events);
      if (checkWinner(state, events)) break;
      for (const lane of me.lanes) {
        if (lane.creature) Object.assign(lane.creature, { drowsy: false, sparked: false, boost: 0 });
      }
      if (state.turn >= RULES.maxTurns) {
        finish(state, events, 'draw');
        break;
      }
      startTurn(state, events, other(player));
      break;
    }
  }
  checkWinner(state, events);
  return { state, events };
}

function startTurn(state: GameState, events: GameEvent[], player: PlayerId): void {
  state.active = player;
  state.turn++;
  const me = state.players[player];
  me.actions = state.turn === 1 ? RULES.firstTurnActions : RULES.actionsPerTurn;
  me.walks = RULES.walksPerTurn;
  events.push({ type: 'turnStarted', player, turn: state.turn });
  me.lanes.forEach((lane, i) => {
    const card = lane.building ? getCard(lane.building) : null;
    if (card?.type === 'building' && card.trigger === 'turnStart') {
      runEffects(state, events, player, card.effects, { source: i, side: 'none' });
    }
  });
  draw(state, events, player, 1);
}

/** All attacks land at the same moment, then the fallen are removed. */
function combat(state: GameState, events: GameEvent[]): void {
  const player = state.active;
  const foe = other(player);
  state.players[player].lanes.forEach((mine, i) => {
    const attacker = mine.creature;
    if (!attacker || attacker.drowsy || attacker.sparked) return;
    const theirs = state.players[foe].lanes[i]!;
    const amount = attackOf(mine, theirs);
    const blocked = theirs.creature !== null;
    events.push({ type: 'attacked', player, lane: i, amount, blocked });
    if (blocked) {
      const strikeBack = attackOf(theirs, mine);
      damageCreature(state, events, foe, i, amount);
      damageCreature(state, events, player, i, strikeBack);
    } else {
      damagePlayer(state, events, foe, amount, 'combat');
    }
  });
  removeDead(state, events);
}

// ---------------------------------------------------------------- effects

interface Context {
  /** Lane of the creature or building the effect comes from. */
  source?: number;
  chosen?: number;
  side: TargetKind;
}

function resolve(state: GameState, player: PlayerId, who: Who, ctx: Context): { player: PlayerId; lane: number }[] {
  const foe = other(player);
  const spots = (p: PlayerId, lanes: number[]) =>
    lanes.filter((l) => state.players[p].lanes[l]?.creature).map((lane) => ({ player: p, lane }));
  const every = state.players[player].lanes.map((_, i) => i);
  const src = ctx.source ?? -1;
  switch (who) {
    case 'chosen': return ctx.chosen === undefined ? [] : spots(ctx.side === 'ally' ? player : foe, [ctx.chosen]);
    case 'here': return spots(player, [src]);
    case 'opposite': return spots(foe, [src]);
    case 'neighbours': return src < 0 ? [] : spots(player, [src - 1, src + 1]);
    case 'allies': return spots(player, every.filter((l) => l !== src));
    case 'allAllies': return spots(player, every);
    case 'enemies': return spots(foe, every);
  }
}

function runEffects(state: GameState, events: GameEvent[], player: PlayerId, effects: Effect[], ctx: Context): void {
  for (const e of effects) {
    switch (e.op) {
      case 'damagePlayer': damagePlayer(state, events, other(player), e.amount, 'effect'); break;
      case 'healPlayer': healPlayer(state, events, player, e.amount); break;
      case 'draw': draw(state, events, player, e.amount); break;
      case 'extraWalk': state.players[player].walks += e.amount; break;
      default:
        for (const t of resolve(state, player, e.who, ctx)) {
          const creature = state.players[t.player].lanes[t.lane]!.creature!;
          if (e.op === 'damage') damageCreature(state, events, t.player, t.lane, e.amount);
          else if (e.op === 'heal') healCreature(state, events, t.player, t.lane, e.amount);
          else if (e.op === 'boost') {
            creature.boost += e.amount;
            events.push({ type: 'creatureBoosted', ...t, amount: e.amount });
          } else if (e.op === 'drowse') {
            creature.drowsy = true;
            events.push({ type: 'creatureDrowsy', ...t });
          } else if (e.op === 'wake') {
            if (!creature.drowsy) continue;
            creature.drowsy = false;
            events.push({ type: 'creatureWoke', ...t });
          } else if (e.op === 'shield') {
            if (creature.shield) continue;
            creature.shield = true;
            events.push({ type: 'creatureShielded', ...t });
          } else if (e.op === 'swap') {
            if (healthOf(creature) <= 0) continue;
            moveCreature(state, events, t.player, t.lane, t.lane > 0 ? t.lane - 1 : 1, true);
          } else {
            const lanes = state.players[t.player].lanes;
            const to = [t.lane - 1, t.lane + 1].find((l) => lanes[l] && !lanes[l]!.creature);
            if (to !== undefined) moveCreature(state, events, t.player, t.lane, to, true);
          }
        }
    }
  }
  removeDead(state, events);
}

function damageCreature(state: GameState, events: GameEvent[], player: PlayerId, lane: number, amount: number): void {
  if (amount <= 0) return;
  const creature = state.players[player].lanes[lane]!.creature!;
  if (creature.shield) {
    creature.shield = false;
    events.push({ type: 'shieldBroken', player, lane });
    return;
  }
  creature.damage += amount;
  events.push({ type: 'creatureDamaged', player, lane, amount });
}

function healCreature(state: GameState, events: GameEvent[], player: PlayerId, lane: number, amount: number): void {
  const creature = state.players[player].lanes[lane]!.creature!;
  const healed = Math.min(amount, creature.damage);
  if (healed <= 0) return;
  creature.damage -= healed;
  events.push({ type: 'creatureHealed', player, lane, amount: healed });
}

function damagePlayer(
  state: GameState, events: GameEvent[], player: PlayerId, amount: number, reason: 'combat' | 'effect' | 'fatigue',
): void {
  if (amount <= 0) return;
  state.players[player].health -= amount;
  events.push({ type: 'playerDamaged', player, amount, reason });
}

function healPlayer(state: GameState, events: GameEvent[], player: PlayerId, amount: number): void {
  const p = state.players[player];
  const healed = Math.min(amount, (state.maxHealth ?? RULES.maxHealth) - p.health);
  if (healed <= 0) return;
  p.health += healed;
  events.push({ type: 'playerHealed', player, amount: healed });
}

function draw(state: GameState, events: GameEvent[], player: PlayerId, count: number): void {
  const p = state.players[player];
  for (let i = 0; i < count; i++) {
    const cardId = p.deck.pop();
    if (cardId === undefined) {
      damagePlayer(state, events, player, p.fatigue++, 'fatigue');
    } else if (p.hand.length >= RULES.handLimit) {
      p.discard.push(cardId);
      events.push({ type: 'cardBurned', player, cardId });
    } else {
      p.hand.push(cardId);
      events.push({ type: 'cardDrawn', player, cardId });
    }
  }
}

/** Moves a creature one lane. If the lane is taken by a friend, the two swap. */
function moveCreature(
  state: GameState, events: GameEvent[], player: PlayerId, from: number, to: number, shoved: boolean,
): void {
  const lanes = state.players[player].lanes;
  [lanes[from]!.creature, lanes[to]!.creature] = [lanes[to]!.creature, lanes[from]!.creature];
  events.push({ type: 'moved', player, from, to, shoved });
}

/** What a walk sets off: the walker's own ability, then the building it walked up to. */
function arrive(state: GameState, events: GameEvent[], player: PlayerId, lane: number): void {
  const spot = state.players[player].lanes[lane]!;
  const walker = getCreature(spot.creature!.cardId);
  if (walker.onWalk) {
    events.push({ type: 'triggered', player, lane, cardId: walker.id, trigger: 'walk' });
    runEffects(state, events, player, walker.onWalk, { source: lane, side: 'none' });
  }
  // Its own ability could, in principle, have moved or felled it.
  if (spot.creature) runBuilding(state, events, player, lane, 'walkIn');
}

function runBuilding(state: GameState, events: GameEvent[], player: PlayerId, lane: number, trigger: 'walkIn' | 'deathHere'): void {
  const id = state.players[player].lanes[lane]!.building;
  const card = id ? getCard(id) : null;
  if (card?.type !== 'building' || card.trigger !== trigger) return;
  events.push({ type: 'triggered', player, lane, cardId: card.id, trigger });
  runEffects(state, events, player, card.effects, { source: lane, side: 'none' });
}

/**
 * Everyone who has fallen leaves together, then their last words are heard, the
 * active player's first. Those can fell others, who take their own turn after.
 */
function removeDead(state: GameState, events: GameEvent[]): void {
  const fallen: { player: PlayerId; lane: number; cardId: string }[] = [];
  for (const player of [0, 1] as const) {
    const p = state.players[player];
    p.lanes.forEach((lane, i) => {
      if (lane.creature && healthOf(lane.creature) <= 0) {
        const { cardId } = lane.creature;
        lane.creature = null;
        p.discard.push(cardId);
        events.push({ type: 'creatureDied', player, lane: i, cardId });
        fallen.push({ player, lane: i, cardId });
      }
    });
  }
  fallen.sort((a, b) => Number(a.player !== state.active) - Number(b.player !== state.active));
  for (const { player, lane, cardId } of fallen) {
    const { onDeath } = getCreature(cardId);
    if (onDeath) {
      events.push({ type: 'triggered', player, lane, cardId, trigger: 'death' });
      runEffects(state, events, player, onDeath, { source: lane, side: 'none' });
    }
    runBuilding(state, events, player, lane, 'deathHere');
  }
}

function finish(state: GameState, events: GameEvent[], winner: PlayerId | 'draw'): void {
  state.winner = winner;
  events.push({ type: 'gameOver', winner });
}

function checkWinner(state: GameState, events: GameEvent[]): boolean {
  if (state.winner !== null) return true;
  const [a, b] = state.players;
  if (a.health > 0 && b.health > 0) return false;
  finish(state, events, a.health <= 0 && b.health <= 0 ? 'draw' : a.health <= 0 ? 1 : 0);
  return true;
}

export function cloneState(s: GameState): GameState {
  const clonePlayer = (p: PlayerState): PlayerState => ({
    ...p, deck: [...p.deck], hand: [...p.hand], discard: [...p.discard],
    lanes: p.lanes.map((l) => ({ ...l, creature: l.creature && { ...l.creature } })),
  });
  return { ...s, players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])] };
}
