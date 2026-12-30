import { createGame, RULES, TERRAINS, type Action, type Creature, type GameState } from '../../engine';
import type { Selection } from '../../game/options';

/** One moment in a demo. `act` goes through the real engine, so a demo cannot show an illegal move. */
export type Beat =
  | { say: string }
  | { wait: number }
  /** Shows a fingertip on a piece, found by selector inside the demo. */
  | { tap: string }
  | { pick: Selection }
  | { act: Action };

export interface Scene {
  /** Parts of the real screen this lesson needs. */
  show: { rivalRow?: boolean; rivalBar?: boolean; myBar?: boolean; hand?: boolean; rummage?: boolean };
  start: () => GameState;
  beats: Beat[];
  /** After watching, the player has a go. Any of these moves completes it. */
  turn?: { prompt: string; done: string; moves: Action['type'][] };
}

export interface Page {
  id: string;
  title: string;
  text: string;
  /** Without a scene, the page draws its own demo. */
  scene?: Scene;
}

interface Setup {
  mine?: (Partial<Creature> & { cardId: string } | null)[];
  theirs?: (Partial<Creature> & { cardId: string } | null)[];
  hand?: string[];
  /** Cards to be drawn, first one first. */
  next?: string[];
  rivalHealth?: number;
}

/** A small, fixed position: your turn, full actions, lanes in the same order for everyone. */
function position({ mine = [], theirs = [], hand = [], next = [], rivalHealth }: Setup): GameState {
  const { state } = createGame({ seed: 1 });
  state.turn = 3;
  state.active = 0;
  state.players.forEach((p, i) => {
    const team = i === 0 ? mine : theirs;
    p.hand = i === 0 ? [...hand] : ['slug-rain', 'slug-rain', 'slug-rain'];
    p.discard = [];
    p.actions = RULES.actionsPerTurn;
    p.walks = RULES.walksPerTurn;
    p.lanes = TERRAINS.map((terrain, lane) => ({
      terrain, building: null,
      creature: team[lane] ? { uid: state.nextUid++, damage: 0, boost: 0, drowsy: false, sparked: false, ...team[lane] } : null,
    }));
  });
  state.players[0].deck.push(...[...next].reverse());
  if (rivalHealth !== undefined) state.players[1].health = rivalHealth;
  return state;
}

const card = (index: number) => `[data-hand="0"] > :nth-child(${index + 1}) [data-flight]`;
const plot = (lane: number, player = 0) => `[data-lane="${player}:${lane}"]`;
const inHand = (index: number): Beat => ({ pick: { kind: 'hand', index } });
const onPlot = (lane: number): Beat => ({ pick: { kind: 'lane', player: 0, lane } });

/** One rule to a page. Lanes are always Compost, Glasshouse, Bramble, Pond, from 0 to 3. */
export const PAGES: Page[] = [
  {
    id: 'goal',
    title: 'Beat the rival gardener',
    text: `Your four plots face your rival's four. Bring their health from ${RULES.maxHealth} to 0 before yours runs out.`,
    scene: {
      show: { rivalRow: true, rivalBar: true, myBar: true },
      start: () => position({ mine: [{ cardId: 'turnip-brute' }, { cardId: 'pane-fox' }], theirs: [{ cardId: 'mulch-mole' }], rivalHealth: 4 }),
      beats: [
        { say: 'Rival on top, you below. They have 4 health left.' }, { wait: 2200 },
        { say: 'End your turn and your creatures attack straight ahead.' }, { wait: 1500 },
        { act: { type: 'endTurn' } },
        { say: 'Nobody blocked the fox, so it hit the gardener. You win!' }, { wait: 600 },
      ],
    },
  },
  {
    id: 'plant',
    title: 'Plant on home soil',
    text: `A creature can only be planted on its own terrain. While it stays at home it has +${RULES.homeAttack} attack.`,
    scene: {
      show: { myBar: true, hand: true },
      start: () => position({ hand: ['pane-fox', 'bog-choir', 'turnip-brute'] }),
      beats: [
        { say: 'The Pane Fox is a Glasshouse creature.' }, { wait: 1100 },
        { tap: card(0) }, inHand(0), { wait: 1100 },
        { say: 'Only the Glasshouse plot lights up.' }, { wait: 1300 },
        { tap: plot(1) }, { act: { type: 'play', hand: 0, lane: 1 } },
        { say: '3 attack on the card, 4 at home.' }, { wait: 1700 },
      ],
      turn: { prompt: 'Your go: drag a card to its matching plot, or tap both.', done: 'Planted, with +1 attack for being home.', moves: ['play'] },
    },
  },
  {
    id: 'walk',
    title: 'The spell walk',
    text: 'Once a turn, one creature can walk to the plot beside it for free. Any terrain will do, but it leaves its home bonus behind.',
    scene: {
      show: { myBar: true },
      start: () => position({ mine: [null, { cardId: 'pane-fox' }] }),
      beats: [
        { say: 'Tap a creature to see where it can walk.' }, { wait: 1000 },
        { tap: plot(1) }, onPlot(1), { wait: 1500 },
        { tap: plot(2) }, { act: { type: 'walk', from: 1, to: 2 } },
        { say: 'Away from home, 4 attack becomes 3.' }, { wait: 1800 },
      ],
      turn: { prompt: 'Your go: drag the fox one plot left or right.', done: 'That was free. One walk a turn.', moves: ['walk'] },
    },
  },
  {
    id: 'wait',
    title: 'New creatures wait',
    text: 'A creature is drowsy on the turn you plant it, so it cannot attack yet. It wakes in time for your next turn.',
    scene: {
      show: { rivalRow: true, rivalBar: true, hand: true },
      start: () => position({ mine: [{ cardId: 'turnip-brute' }], hand: ['pane-fox'] }),
      beats: [
        { say: 'The turnip is ready. The fox is about to be planted.' }, { wait: 1300 },
        { act: { type: 'play', hand: 0, lane: 1 } },
        { say: 'In shadow with a sleep badge: drowsy.' }, { wait: 1900 },
        { act: { type: 'endTurn' } },
        { act: { type: 'endTurn' } },
        { say: 'Your next turn: the fox is awake.' }, { wait: 1400 },
        { act: { type: 'endTurn' } },
        { say: 'Now both attack.' }, { wait: 600 },
      ],
    },
  },
  {
    id: 'actions',
    title: 'Spend your actions',
    text: `You get ${RULES.actionsPerTurn} actions a turn to play cards, or Rummage to draw one. The very first turn has only ${RULES.firstTurnActions}, and whoever goes second starts with an extra card.`,
    scene: {
      show: { myBar: true, hand: true, rummage: true },
      start: () => position({ hand: ['mulch-mole'], next: ['heron-magistrate', 'worm-council'] }),
      beats: [
        { say: 'Two flames, two actions.' }, { wait: 1300 },
        { tap: '[data-rummage]' }, { act: { type: 'rummage' } },
        { say: 'Rummage: one flame out, one card in.' }, { wait: 1500 },
        { tap: card(0) }, inHand(0), { wait: 500 }, { tap: plot(0) }, { act: { type: 'play', hand: 0, lane: 0 } },
        { say: 'The second flame planted the mole.' }, { wait: 1500 },
      ],
      turn: { prompt: 'Your go: press Rummage.', done: 'One action spent, one card drawn.', moves: ['rummage', 'play'] },
    },
  },
  {
    id: 'cards',
    title: 'Spells, buildings, combat',
    text: 'Spells work once and buildings stay on their plot. In combat, both creatures hit each other at the same moment.',
    scene: {
      show: { rivalRow: true, hand: true },
      start: () => position({
        mine: [{ cardId: 'turnip-brute', damage: 2 }], theirs: [{ cardId: 'mulch-mole' }, null, { cardId: 'thorn-hound' }],
        hand: ['slug-rain', 'potting-shed'],
      }),
      beats: [
        { say: 'Slug Rain, a spell: 3 damage.' }, { wait: 700 },
        inHand(0), { wait: 700 }, { tap: plot(2, 1) }, { act: { type: 'play', hand: 0, lane: 2 } }, { wait: 500 },
        { say: 'Potting Shed, a building: heals whoever lives there.' }, { wait: 700 },
        inHand(0), { wait: 700 }, { tap: plot(0) }, { act: { type: 'play', hand: 0, lane: 0 } }, { wait: 700 },
        { say: 'End of turn: they trade blows.' }, { wait: 700 },
        { act: { type: 'endTurn' } },
        { act: { type: 'endTurn' } },
        { say: 'Next turn, the shed healed the turnip by 3.' }, { wait: 800 },
      ],
    },
  },
  {
    id: 'party',
    title: 'Play with friends',
    text: 'Host a party on a big screen and join from your phone with its room code. Your hand stays on your phone, and in 2v2 you share a garden with a teammate.',
  },
];
