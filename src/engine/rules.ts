import type { Terrain } from './types';

/** Every tunable number in the game lives here or in cards.json. */
export const RULES = {
  lanes: 4,
  maxHealth: 25,
  actionsPerTurn: 2,
  /** Going first is a big edge, so the very first turn is shorter. */
  firstTurnActions: 1,
  walksPerTurn: 1,
  openingHand: 5,
  /** Extra opening cards for whoever goes second. */
  secondPlayerBonus: 1,
  handLimit: 7,
  rummageCost: 1,
  /** Attack bonus for a creature standing on its own terrain. */
  homeAttack: 1,
  /** Safety net. Fatigue ends real games long before this. */
  maxTurns: 200,
} as const;

export const TERRAINS: readonly Terrain[] = ['compost', 'glasshouse', 'bramble', 'pond'];
