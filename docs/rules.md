# Spell Walk: rules

After dark, the allotments wake up. Two rival gardeners send vegetables, pond life and restless scarecrows across the plots until one gives up their garden.

**Goal:** bring the rival gardener from 25 health to 0.

## Setup

- Each player has a 64-card deck: three of each of the 16 creatures, and one of each of the 8 buildings and 8 spells.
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

## Reading a card

Every card says the same thing in the same order: **when** it happens, then **what** it does.

| Badge | When it happens |
| --- | --- |
| Spark | You use it on your turn, for free. That creature will not attack this turn |
| On walk | Each time this creature takes a walk, in the lane it arrives in |
| On death | When this creature falls, from the lane it fell in |
| Cast | Once, as you play the spell |
| Turn start | At the start of each of your turns, while the building stands |
| Lane aura | Always, while the building stands |
| Walk-in | When one of your creatures walks into this lane |
| Death here | When one of your creatures falls in this lane |

The shape says what kind of card it is: creatures are **arches**, spells are **scrolls** with a red seal, buildings are **stone blocks**. When you pick a card, the lanes it can go to show exactly what would happen there, and the rest go dark.

## Cards

**Creatures** are planted on their own terrain and nowhere else. They arrive drowsy. After that they can walk anywhere.

- **At home:** a creature on its own terrain has +1 attack. Walking away gives that up, but frees the lane for another creature.
- **Shield:** the next damage a creature would take is ignored, and the shield breaks. A creature has one shield at most.
- **Drowsy:** cannot attack or Spark. It still hits back when attacked. This wears off at the end of its owner's turn.

**Buildings** go in any lane and stay there. Some buildings and spells have a terrain's colour. That only says which family they belong to, not where they can go. A lane holds one creature and one building.

**Spells** happen once and are discarded.

Playing a creature or building where you already have one replaces the old one.

## Attacking

At the end of your turn, each creature that is awake and has not Sparked attacks the lane opposite.

- **Creature there:** they damage each other at the same moment. Damage stays until healed.
- **Lane empty:** the rival gardener takes the damage.

## Small print

- Only the creature that takes the walk sets off On walk and Walk-in. A friend it swaps with does not, and neither does a creature that is shoved or swapped by a card.
- Creatures that fall together leave together. Then their On death abilities happen, the active player's first. Replacing a creature is not a death.
- Attack never goes below 0.
- Swap moves a creature one lane left and trades places with anyone there. From the first lane it goes right.

- You can hold 7 cards. Anything drawn beyond that is discarded.
- If your deck is empty, each draw hurts: 1 damage, then 2, then 3, and so on.
- A shoved creature moves to the empty lane on its left, or its right if the left is taken. With no empty lane beside it, nothing happens.
- If both gardeners reach 0 together, or the match reaches turn 200, it is a draw.

The numbers above live in `src/engine/rules.ts`. Card numbers live in `src/data/cards.json`.
