import {
  applyAction, createGame, nextRandom, other, RULES, shuffle, starterDeck,
  type Action, type GameEvent, type GameState, type PlayerId,
} from '../engine';

export type Mode = '1v1' | '2v2';
/** Seats 0 and 2 are team 0; seats 1 and 3 are team 1. */
export type Seat = 0 | 1 | 2 | 3;

export const teamOf = (seat: Seat): PlayerId => (seat % 2) as PlayerId;
export const seatsIn = (mode: Mode): Seat[] => (mode === '1v1' ? [0, 1] : [0, 1, 2, 3]);

/** Everything that differs from 1v1. See docs/party.md. */
export const TEAM_RULES = {
  maxHealth: 35,
} as const;

/** The cards that belong to one player rather than to their team's garden. */
export interface Pack {
  deck: string[];
  hand: string[];
  fatigue: number;
}

/**
 * A match with two or four people at it. The 1v1 engine runs every turn as it
 * always has: `game.players[team]` is a team's shared garden, and holds the
 * cards of whichever teammate is playing or up next. The other teammate's
 * cards wait in `resting`. So 2v2 adds seating to the rules and changes no rule.
 */
export interface Table {
  mode: Mode;
  game: GameState;
  /** Seats in turn order. Turn n is played by order[(n - 1) % order.length]. */
  order: Seat[];
  /** Cards of each seat that is not in its team's slot, keyed by seat. */
  resting: Partial<Record<Seat, Pack>>;
}

/** An engine event and the seat it concerns, for events about a player's own cards or turn. */
export interface SeatedEvent {
  event: GameEvent;
  seat: Seat;
}

export interface TableStep {
  table: Table;
  events: SeatedEvent[];
}

const seatOfTurn = (table: Pick<Table, 'order'>, turn: number): Seat => table.order[(turn - 1) % table.order.length]!;

export const activeSeat = (table: Table): Seat => seatOfTurn(table, table.game.turn);

/** Whose cards sit in this team's slot: the player whose turn it is, or that team's next one. */
export function slotSeat(table: Table, team: PlayerId): Seat {
  const { turn, active } = table.game;
  if (team === active) return seatOfTurn(table, turn);
  return seatOfTurn(table, turn + 1);
}

/** The teammate a team last saw play (or its first one before that). What onlookers are shown. */
export function shownSeat(table: Table, team: PlayerId): Seat {
  const { turn, active } = table.game;
  if (team === active) return seatOfTurn(table, turn);
  return turn > 1 ? seatOfTurn(table, turn - 1) : seatOfTurn(table, turn + 1);
}

export function packOf(table: Table, seat: Seat): Pack {
  return table.resting[seat] ?? table.game.players[teamOf(seat)];
}

export function createTable(mode: Mode, seed: number, first: PlayerId = 0): TableStep {
  if (mode === '1v1') {
    const { state, events } = createGame({ seed, first });
    const order: Seat[] = [first, other(first)];
    return { table: { mode, game: state, order, resting: {} }, events: seated(events, 0, order) };
  }
  const { state, events } = createGame({ seed, first, maxHealth: TEAM_RULES.maxHealth });
  const foe = other(first);
  const order: Seat[] = [first, foe, (first + 2) as Seat, (foe + 2) as Seat];
  const table: Table = { mode, game: state, order, resting: {} };
  const dealt = seated(events, 0, order);
  const start = dealt.findIndex((e) => e.event.type === 'turnStarted');
  const late: SeatedEvent[] = [];
  for (const seat of [order[2]!, order[3]!]) {
    const shuffled = shuffle(starterDeck(), state.rng);
    state.rng = shuffled.seed;
    const pack: Pack = { deck: shuffled.items, hand: [], fatigue: 1 };
    for (let i = 0; i < RULES.openingHand; i++) {
      const cardId = pack.deck.pop()!;
      pack.hand.push(cardId);
      late.push({ seat, event: { type: 'cardDrawn', player: teamOf(seat), cardId } });
    }
    table.resting[seat] = pack;
  }
  dealt.splice(start, 0, ...late);
  return { table, events: dealt };
}

/** Pure, like applyAction. Throws IllegalAction for a move the rules forbid. */
export function applyToTable(previous: Table, action: Action): TableStep {
  const { state, events } = applyAction(previous.game, action);
  const { order } = previous;
  const table: Table = { ...previous, game: state, resting: { ...previous.resting } };
  // Before the turn passes, the other team's slot already holds the player who is up next.
  const out = seated(events, previous.game.turn, order);
  if (order.length === 4 && state.turn !== previous.game.turn) {
    const done = seatOfTurn(table, previous.game.turn);
    const next = seatOfTurn(table, previous.game.turn + 2);
    const slot = state.players[teamOf(done)];
    const incoming = table.resting[next]!;
    table.resting[done] = { deck: slot.deck, hand: slot.hand, fatigue: slot.fatigue };
    delete table.resting[next];
    Object.assign(slot, { deck: [...incoming.deck], hand: [...incoming.hand], fatigue: incoming.fatigue });
  }
  return { table, events: out };
}

/** Marks each event with a seat: the team's player on this turn, or the one coming up. */
function seated(events: GameEvent[], turnBefore: number, order: Seat[]): SeatedEvent[] {
  let turn = turnBefore;
  const lead = order[0]!;
  return events.map((event) => {
    if (event.type === 'turnStarted') turn = event.turn;
    const player = 'player' in event ? event.player : teamOf(seatOfTurn({ order }, Math.max(turn, 1)));
    let seat: Seat;
    if (turn === 0) seat = player === teamOf(lead) ? lead : order[1]!;
    else {
      const now = seatOfTurn({ order }, turn);
      seat = teamOf(now) === player ? now : seatOfTurn({ order }, turn + 1);
    }
    return { event, seat };
  });
}

/** A coin toss for who goes first, from the match's own seed. */
export const tossFirst = (seed: number): PlayerId => (nextRandom(seed ^ 0x5f3759df).value < 0.5 ? 0 : 1);
