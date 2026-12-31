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

/**
 * Three of every creature, one of every spell and building: 64 cards. Of the
 * mixes tried, this one is the fairest to whoever goes first.
 */
export function starterDeck(): string[] {
  return CARDS.flatMap((c) => (c.type === 'creature' ? [c.id, c.id, c.id] : [c.id]));
}
