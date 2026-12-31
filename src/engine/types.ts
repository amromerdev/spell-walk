export type PlayerId = 0 | 1;
export type Terrain = 'compost' | 'glasshouse' | 'bramble' | 'pond';
export type TargetKind = 'none' | 'ally' | 'enemy';

/** Which creatures an effect touches, always relative to the card's owner and lane. */
export type Who =
  | 'chosen' | 'here' | 'opposite' | 'neighbours'
  | 'allies' // all friendly creatures except the source
  | 'allAllies' | 'enemies';

export type Effect =
  | { op: 'damage'; who: Who; amount: number }
  | { op: 'heal'; who: Who; amount: number }
  | { op: 'boost'; who: Who; amount: number }
  | { op: 'drowse'; who: Who }
  | { op: 'shove'; who: Who }
  /** Moves a creature one lane left (right, from the first lane), trading places with anyone there. */
  | { op: 'swap'; who: Who }
  /** The next damage it would take is ignored. */
  | { op: 'shield'; who: Who }
  /** Ends drowsiness at once. */
  | { op: 'wake'; who: Who }
  | { op: 'damagePlayer'; amount: number }
  | { op: 'healPlayer'; amount: number }
  | { op: 'draw'; amount: number }
  | { op: 'extraWalk'; amount: number };

interface CardBase {
  id: string;
  name: string;
  cost: number;
  effects: Effect[];
  /** Spells and buildings: the garden family it belongs to. Only a colour; it does not limit where the card goes. */
  terrain?: Terrain;
}
/** A creature's `effects` are its Spark. With none, it cannot Spark. */
export interface CreatureCard extends CardBase {
  type: 'creature';
  terrain: Terrain;
  attack: number;
  health: number;
  target: TargetKind;
  /** Happens each time it takes a walk, in the lane it arrives in. Being shoved or swapped is not a walk. */
  onWalk?: Effect[];
  /** Happens as it falls, from the lane it fell in. */
  onDeath?: Effect[];
}
export interface BuildingCard extends CardBase {
  type: 'building';
  /** When `effects` happen: at dawn, when a friend walks into this lane, or when a friend falls in it. */
  trigger?: 'turnStart' | 'walkIn' | 'deathHere';
  /** Always on: attack for the friend in this lane, or for the creature opposite. */
  aura?: { attack?: number; opposite?: number };
}
export interface SpellCard extends CardBase {
  type: 'spell';
  target: TargetKind;
}
export type Card = CreatureCard | BuildingCard | SpellCard;

export interface Creature {
  uid: number;
  cardId: string;
  damage: number;
  /** Extra attack until the end of its controller's turn. */
  boost: number;
  /** Cannot attack or Spark. Wears off at the end of its controller's turn. */
  drowsy: boolean;
  /** Used its Spark this turn, so it will not attack. */
  sparked: boolean;
  /** Ignores the next damage it would take, then breaks. */
  shield?: boolean;
}
export interface Lane {
  terrain: Terrain;
  creature: Creature | null;
  building: string | null;
}
export interface PlayerState {
  health: number;
  actions: number;
  walks: number;
  /** Damage the next draw from an empty deck will deal. */
  fatigue: number;
  /** The next card drawn is the last element. */
  deck: string[];
  hand: string[];
  discard: string[];
  lanes: Lane[];
}
export interface GameState {
  rng: number;
  turn: number;
  active: PlayerId;
  nextUid: number;
  winner: PlayerId | 'draw' | null;
  /** Only set when a mode changes it (2v2). Otherwise RULES.maxHealth applies. */
  maxHealth?: number;
  players: [PlayerState, PlayerState];
}

export type Action =
  /** `lane`: where to put a creature or building, or which creature a spell targets. */
  | { type: 'play'; hand: number; lane?: number }
  /** `target`: lane of the chosen creature, when the Spark needs one. */
  | { type: 'spark'; lane: number; target?: number }
  | { type: 'walk'; from: number; to: number }
  | { type: 'rummage' }
  | { type: 'endTurn' };

/** Everything the UI needs to animate. `player` is always who it happened to. */
export type GameEvent =
  | { type: 'turnStarted'; player: PlayerId; turn: number }
  | { type: 'cardDrawn'; player: PlayerId; cardId: string }
  | { type: 'cardBurned'; player: PlayerId; cardId: string }
  | { type: 'cardPlayed'; player: PlayerId; cardId: string; lane?: number }
  | { type: 'sparked'; player: PlayerId; lane: number; cardId: string }
  | { type: 'moved'; player: PlayerId; from: number; to: number; shoved: boolean }
  | { type: 'attacked'; player: PlayerId; lane: number; amount: number; blocked: boolean }
  | { type: 'creatureDamaged'; player: PlayerId; lane: number; amount: number }
  | { type: 'creatureHealed'; player: PlayerId; lane: number; amount: number }
  | { type: 'creatureBoosted'; player: PlayerId; lane: number; amount: number }
  | { type: 'creatureDrowsy'; player: PlayerId; lane: number }
  | { type: 'creatureShielded'; player: PlayerId; lane: number }
  /** A shield took the hit instead. */
  | { type: 'shieldBroken'; player: PlayerId; lane: number }
  | { type: 'creatureWoke'; player: PlayerId; lane: number }
  /** A card's own ability went off. What it did follows. Sparks and dawn have their own events. */
  | { type: 'triggered'; player: PlayerId; lane: number; cardId: string; trigger: 'walk' | 'death' | 'walkIn' | 'deathHere' }
  | { type: 'creatureDied'; player: PlayerId; lane: number; cardId: string }
  | { type: 'playerDamaged'; player: PlayerId; amount: number; reason: 'combat' | 'effect' | 'fatigue' }
  | { type: 'playerHealed'; player: PlayerId; amount: number }
  | { type: 'gameOver'; winner: PlayerId | 'draw' };

export interface Result {
  state: GameState;
  events: GameEvent[];
}
