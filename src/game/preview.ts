import { applyAction, attackOf, getCard, other, type Action, type GameEvent, type GameState, type PlayerId } from '../engine';
import { laneKey, type Chip, type Options } from './options';
import { linesOf } from './words';

/**
 * What each choice would do, found by really doing it to a copy of the game.
 * So a preview knows about shields, auras and chain reactions, and can never
 * promise something the rules will not deliver. Cards a screen cannot see are
 * blank in its copy, and stay blank here.
 */
export function withPreviews(state: GameState, options: Options): Options {
  const marks = new Map<string, Chip[]>();
  for (const [key, action] of options.lanes) marks.set(key, outcome(state, action, key));
  const sweep = options.cast ?? options.spark;
  const touched = sweep ? byLane(applyAction(state, sweep).events) : new Map<string, Chip[]>();
  const say = (action?: Action) => (action ? outcome(state, action, '').slice(1).map((c) => c.text) : []);
  return { ...options, marks, touched, walkSays: [say(options.walkLeft), say(options.walkRight)] };
}

/** The outcome of one move, as chips for the lane it is aimed at. */
function outcome(state: GameState, action: Action, key: string): Chip[] {
  const { state: after, events } = applyAction(state, action);
  const me = state.active;
  if (action.type === 'play') {
    const card = getCard(state.players[me].hand[action.hand]!);
    const lane = state.players[me].lanes[action.lane!];
    if (card.type === 'creature') return [{ text: lane?.creature ? 'Replace' : 'Plant', tone: 'plain' }, { text: `${attackAt(after, me, action.lane!)} ATK`, tone: 'good' }];
    if (card.type === 'building') return [{ text: lane?.building ? 'Replace' : 'Build', tone: 'plain' }, { text: linesOf(card.id)[0]!.short.join(' + '), tone: 'good' }];
  }
  const chips: Chip[] = [];
  if (action.type === 'walk') {
    chips.push({ text: state.players[me].lanes[action.to]!.creature ? 'Swap' : 'Walk', tone: 'plain' });
    const attack = attackAt(after, me, action.to);
    if (attack !== attackAt(state, me, action.from)) chips.push({ text: `${attack} ATK`, tone: attack > attackAt(state, me, action.from) ? 'good' : 'plain' });
  }
  const lanes = byLane(events);
  chips.push(...(lanes.get(key) ?? []));
  // Anything that spills over to another lane gets an arrow pointing at the garden it lands in.
  for (const [where, more] of lanes) {
    if (where !== key) chips.push(...more.map((c) => ({ ...c, text: `${where[0] === String(me) ? '▼' : '▲'} ${c.text}` })));
  }
  const walks = after.players[me].walks - state.players[me].walks + (action.type === 'walk' ? 1 : 0);
  if (walks > 0) chips.push({ text: `+${walks} walk`, tone: 'good' });
  const drawn = events.filter((e) => e.type === 'cardDrawn' && e.player === me).length;
  if (drawn > 0) chips.push({ text: `Draw ${drawn}`, tone: 'good' });
  return chips;
}

const attackAt = (state: GameState, player: PlayerId, lane: number): number =>
  attackOf(state.players[player].lanes[lane]!, state.players[other(player)].lanes[lane]!);

function byLane(events: GameEvent[]): Map<string, Chip[]> {
  const out = new Map<string, Chip[]>();
  const add = (player: PlayerId, lane: number, chip: Chip) => {
    const key = laneKey(player, lane);
    out.set(key, [...(out.get(key) ?? []), chip]);
  };
  for (const e of events) {
    switch (e.type) {
      case 'creatureDamaged': add(e.player, e.lane, { text: `${e.amount} DMG`, tone: 'harm' }); break;
      case 'creatureDied': add(e.player, e.lane, { text: 'KO', tone: 'harm' }); break;
      case 'shieldBroken': add(e.player, e.lane, { text: 'Blocked', tone: 'plain' }); break;
      case 'creatureShielded': add(e.player, e.lane, { text: 'Shield', tone: 'good' }); break;
      case 'creatureHealed': add(e.player, e.lane, { text: `+${e.amount} HP`, tone: 'good' }); break;
      case 'creatureBoosted': add(e.player, e.lane, { text: `+${e.amount} ATK`, tone: 'good' }); break;
      case 'creatureDrowsy': add(e.player, e.lane, { text: 'Drowsy', tone: 'sleep' }); break;
      case 'creatureWoke': add(e.player, e.lane, { text: 'Wake', tone: 'good' }); break;
      case 'moved': if (e.shoved) add(e.player, e.from, { text: e.to < e.from ? '◀ Swap' : 'Swap ▶', tone: 'plain' }); break;
    }
  }
  // Nothing else matters to something that is about to fall.
  for (const [key, chips] of out) if (chips.some((c) => c.text === 'KO')) out.set(key, chips.filter((c) => c.tone === 'harm'));
  return out;
}
