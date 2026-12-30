import data from '../data/cards.json';
import type { Card, CreatureCard } from './types';

export const CARDS = data as unknown as readonly Card[];
const byId = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id: string): Card {
  const card = byId.get(id);
  if (!card) throw new Error(`Unknown card: ${id}`);
  return card;
}

export function getCreature(id: string): CreatureCard {
  const card = getCard(id);
  if (card.type !== 'creature') throw new Error(`Not a creature: ${id}`);
  return card;
}

/** Two copies of every card: 40 cards. */
export function starterDeck(): string[] {
  return CARDS.flatMap((c) => [c.id, c.id]);
}
