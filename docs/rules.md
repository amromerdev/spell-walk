# Spell Walk: rules

After dark, the allotments wake up. Two rival gardeners send vegetables, pond life and restless scarecrows across the plots until one gives up their garden.

**Goal:** bring the rival gardener from 25 health to 0.

## Setup

- Each player has a 40-card deck: two copies of each of the 20 starter cards.
- Each garden has four lanes in a random order: one Compost, one Glasshouse, one Bramble, one Pond.
- Both players draw 5 cards. Whoever goes second draws 1 extra.

## Your turn

1. Your buildings do their work.
2. Draw a card.
3. Do any of these, in any order:
   - **Play a card.** You have 2 actions each turn, but only 1 on the first turn of the match. Cards cost 0, 1 or 2.
   - **Walk.** Once a turn, for free, move one of your creatures to the lane beside it. If a friend is there, they swap.
   - **Spark.** Use a creature's ability for free. It will not attack this turn.
   - **Rummage.** Spend 1 action to draw a card.
4. End your turn. Your creatures attack.

## Cards

**Creatures** are planted on their own terrain and nowhere else. They arrive drowsy. After that they can walk anywhere.

- **At home:** a creature on its own terrain has +1 attack. Walking away gives that up, but frees the lane for another creature.
- **Drowsy:** cannot attack or Spark. It still hits back when attacked. This wears off at the end of its owner's turn.

**Buildings** go in any lane and stay there. A lane holds one creature and one building.

**Spells** happen once and are discarded.

Playing a creature or building where you already have one replaces the old one.

## Attacking

At the end of your turn, each creature that is awake and has not Sparked attacks the lane opposite.

- **Creature there:** they damage each other at the same moment. Damage stays until healed.
- **Lane empty:** the rival gardener takes the damage.

## Small print

- You can hold 7 cards. Anything drawn beyond that is discarded.
- If your deck is empty, each draw hurts: 1 damage, then 2, then 3, and so on.
- A shoved creature moves to the empty lane on its left, or its right if the left is taken. With no empty lane beside it, nothing happens.
- If both gardeners reach 0 together, or the match reaches turn 200, it is a draw.

The numbers above live in `src/engine/rules.ts`. Card numbers live in `src/data/cards.json`.
