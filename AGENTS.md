# Spell Walk: guide for coding agents

A browser lane card battler: one player against a bot. TypeScript, Vite, Phaser 4, Vitest.

## Commands

- `npm run dev`: play locally. Add `?seed=42` to the address to repeat a match.
- `npm test`: unit tests.
- `npm run build`: type check and production build.
- `npm run simulate`: 1,000 bot matches plus 1,000 for each card. Rewrites `docs/balance-report.md`. Quick run: `npm run simulate -- 200 100`, then restore the report.

## Where things live

| Path | What it holds |
| --- | --- |
| `docs/rules.md` | The rules in plain English. The source of truth |
| `src/data/cards.json` | Every card |
| `src/engine/rules.ts` | Every tunable number that is not on a card |
| `src/engine/engine.ts` | Setup, legal moves, applying moves, combat, effects |
| `src/bot/` | Random bot, gardener bot, match runner |
| `src/game/BoardScene.ts` | Drawing, taps, animation |
| `src/game/options.ts` | Turns legal moves into what a tap can do |
| `src/game/layout.ts` | Laptop and phone positions |
| `docs/art-style.md` | Art direction and prompt template |

## Rules that must hold

1. `src/engine` never imports from `src/game` or `src/bot`, and never uses Phaser, the DOM, timers or `Math.random`.
2. `applyAction(state, action)` is pure: it returns a new state and events, and never changes its input.
3. All randomness goes through `rng.ts`, with its seed in the game state. Same seed and same moves means same match.
4. `legalActions` is the only judge of what is allowed. The UI and bots ask it and never repeat the rules.
5. State is plain data that survives `JSON.stringify`.
6. Bots must not use hidden information: the order of either deck, or the cards in the rival's hand.
7. Animation waits use real time (`wait()` in `BoardScene`), not Phaser's clock, which slows when frames drop.

## Common changes

- **New card using existing effects:** edit `cards.json` only. Then add an SVG at `public/icons/<id>.svg`, credit it in `CREDITS.md`, and update the card count test. `starterDeck()` takes two of every card, so stop it doing that before adding cards that should not be in the starter deck.
- **New kind of effect:** add it to `Effect` in `types.ts`, handle it in `runEffects`, and test it.
- **Rule change:** update `docs/rules.md`, the engine, the tests and the in-game help (`HELP` in `BoardScene.ts`) together, then run the simulation. First-player wins should stay between 47% and 53%.

## Originality

This is an original game. Names, characters, card text, art and sound must be our own. Take nothing from any show, film or other game, including fan remakes. Only add third-party code or assets with a licence that allows it, and record them in `CREDITS.md`.

## Do not do without being asked

Deploy, publish, or spend generation credits.
