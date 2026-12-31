# Spell Walk: guide for coding agents

A browser lane card battler: one player against a bot, or a party with a TV and two to four phones. TypeScript, Vite, React 19, Motion, Vitest.

## Commands

- `npm run dev`: play locally. Add `?seed=42` to the address to repeat a match.
- `npm run party`: build, then serve the game and party rooms on port 4321. `PORT` changes it.
- `npm run dev` also has party rooms, on this computer. `npm run party:dev` opens them to phones.
- `npm test`: unit tests.
- `npm run build`: type check and production build.
- `npm run simulate`: 1,000 bot matches plus 1,000 for each card. Rewrites `docs/balance-report.md`. Quick run: `npm run simulate -- 200 100`, then restore the report.

## Where things live

| Path | What it holds |
| --- | --- |
| `docs/rules.md` | The rules in plain English. The source of truth |
| `src/data/cards.json` | Every card |
| `src/engine/` | Rules: setup, legal moves, applying moves, combat, effects. `rules.ts` has every tunable number |
| `src/bot/` | Random bot, gardener bot, match runner |
| `src/party/table.ts` | Seats and turn order on top of the engine. 2v2 lives here |
| `src/party/redact.ts` | What each screen may be told |
| `src/party/room.ts`, `lobby.ts` | Rooms, seats, reconnects, bots |
| `src/party/protocol.ts` | Every message between screens and server |
| `src/party/client.ts` | A screen's connection, with automatic reconnect |
| `server/` | The WebSocket and web server |
| `src/audio/` | Audio manager, effects (`sfx.ts`), music (`music.ts`) |
| `src/game/match.ts` | One match against the bot; holds the real engine state and the log |
| `src/game/options.ts` | Turns legal moves into what a tap or drop can do |
| `src/ui/stage.ts` | `Stage`: input and the cue queue. `SoloStage`: a match against the bot |
| `src/ui/partyStage.ts` | `PartyStage`: a match run by the server |
| `src/ui/fx/cues.ts` | Engine events to cues, and how each cue changes the view |
| `src/ui/fx/play.ts` | The animation for each cue |
| `src/ui/fx/clock.ts` | Timing: the 1x / 2x toggle and reduced motion |
| `src/ui/components/` | React components. `Board.tsx` the tilted board, `Scene.tsx` its ground, `Standee.tsx` the cut-out pieces, `Portrait.tsx` the four gardeners, `Tv.tsx` the big screen, `Inspect.tsx` full cards up close |
| `src/ui/table/geometry.ts` | Where the tilted table and everything on it lands on screen |
| `src/ui/table/prints.ts` | The ground, plants and skyline, drawn as SVG |
| `src/game/words.ts` | Every word of rules text on a card, written from its data. Never type card text by hand |
| `src/game/preview.ts` | What each choice would do, found by running it on a copy of the game |
| `src/game/ready.ts` | Which creatures could walk or Spark, read from the open board only |
| `src/ui/tutorial/` | The walkthrough. `pages.ts` has the words and scripted demos, `DemoStage.ts` the sandbox they run in |
| `src/ui/styles/diorama.css`, `hud.css`, `lobby.css` | The board and its pieces; the TV match frame; the TV lobby, sized in `--u` so it fits any window shape |
| `src/ui/styles/app.css` | The lino-print look. `src/ui/lino.ts` cuts the rough edges, `textures.ts` makes the ink textures |
| `art/` | Creature art slots, picked up by file name |
| `docs/art-style.md` | Art and interface direction, and the prompt template |

## Rules that must hold

1. `src/engine` never imports from `src/game`, `src/bot` or `src/ui`, and never uses the DOM, timers or `Math.random`.
2. `applyAction(state, action)` is pure: it returns a new state and events, and never changes its input.
3. All randomness goes through `rng.ts`, with its seed in the game state. Same seed and same moves means same match.
4. `legalActions` is the only judge of what is allowed. The UI and bots ask it and never repeat the rules.
5. State is plain data that survives `JSON.stringify`.
6. Bots must not use hidden information: the order of either deck, or the cards in the rival's hand.
7. In a party the server is the only authority. Screens send intents and never change the game themselves.
8. Nothing goes to a screen except through `viewFor`, `openingFor` and `cuesFor` in `redact.ts`. A new cue that names a hidden card must be blanked there. `tests/party.test.ts` fails if anything sent depends on a card the viewer should not know.
9. All sound goes through `audio.play`, called from `play.ts` at the moment it should be heard. Phones start muted.

## How the screen stays in step

The screen never draws the engine state directly. It draws a `BoardView` that trails behind while animations play.

1. A move goes to the engine, which answers at once with the new state and its events.
2. `toCues` turns those into cues such as `CREATURE_PLANTED`, `CREATURE_WALKED`, `ATTACK_WAIT`, `COMBAT_STRIKE`, `CARD_RESOLVED`, `ACTION_SPENT` and `CARD_DRAWN`.
3. The stage plays cues one at a time. Each handler in `play.ts` calls `ctx.commit(cue)` at the moment the change should appear, and awaits its animation.
4. `applyCue` is the only code that changes a view. `tests/cues.test.ts` folds the cues of whole bot matches and checks the view equals the engine state after every move. Keep that test passing.

To add an effect the screen should show: add or reuse an engine event, map it in `toCues`, change the view in `applyCue`, and animate it in `playCue`.

Animation rules:

- Every duration goes through `clock`. Use `clock.wait` for pauses; it runs on real time, so a slow frame rate cannot stall a match.
- Use `move()` for anything that travels or scales and `fade()` for opacity. `move()` is skipped under reduced motion, so the piece must end up in the right place without it.
- Cue animations target `data-` attributes (`data-token`, `data-lane`, `data-card`, `data-deck` and so on). Keep them when changing markup.
- Tokens and cards are stacked wrappers, one per job: fan position, drag offset, hover lift, cue animation. Do not put two animations on the same element.
- Only the ground is tilted in 3D. Lanes and pieces are flat boxes placed over it by `geometry.ts`, so screen measurements stay true. Never put a piece inside `.plane`, and change the tilt only in `TILTS`.
- To add a card: add it to `cards.json`, add `public/icons/<id>.svg` with a row in `CREDITS.md`, and run `python3 scripts/cut-standees.py` if it stands on the board. Its text, preview and hand summary make themselves. A new kind of effect also needs a phrase in `words.ts`, a chip in `preview.ts`, and an event, cue and animation.
- `attackOf` needs the lane opposite, because buildings there can change it.
- Creatures are arches, spells are scrolls, buildings are stone blocks. Keep it that way everywhere a card face appears.
- On the board a card is a standee, never a card frame. Card frames are for the hand, dragging, the card being played, and `Inspect`.
- The TV is `passive`: anything it shows must come from the open board, never from a hand.
- A lane is the tap and drop target. Tokens inside it ignore the pointer, so targets never move with an animation.

## The tutorial

- One rule to a page: a headline, one or two sentences, and a demo. Demos are data in `pages.ts`, played through the real engine, so an illegal step throws. `tests/tutorial.test.ts` checks each lesson still teaches what the rules do.
- `DemoStage` has its own game state. It must not touch the match, a party room or storage.
- The live board and a demo have pieces with the same `data-` names. `play.ts` searches one board at a time: a demo passes `root`, and live matches skip anything inside `[data-tutorial]`.

## Common changes

- **New card using existing effects:** edit `cards.json` only. Then add an SVG at `public/icons/<id>.svg`, credit it in `CREDITS.md`, and update the card count test. `starterDeck()` takes two of every card, so stop it doing that before adding cards that should not be in the starter deck.
- **New kind of effect:** add it to `Effect` in `types.ts`, handle it in `runEffects`, test it, then follow "How the screen stays in step".
- **Rule change:** update `docs/rules.md`, the engine, the tests and the tutorial (`src/ui/tutorial/pages.ts`) together, then run the simulation. First-player wins should stay between 47% and 53%.
- **Creature art:** drop the file in `art/`. See `art/README.md`.

## Originality

This is an original game. Names, characters, card text, art and sound must be our own. Take nothing from any show, film or other game, including fan remakes. Only add third-party code or assets with a licence that allows it, and record them in `CREDITS.md`. The game-icons.net credit must stay in the game's help screen while any of those icons is used.

## Do not do without being asked

Deploy, publish, or spend generation credits.
