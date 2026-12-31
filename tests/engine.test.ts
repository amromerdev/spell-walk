import { describe, expect, it } from 'vitest';
import {
  applyAction, attackOf, CARDS, createGame, healthOf, IllegalAction, legalActions, RULES, starterDeck,
} from '../src/engine';
import { gardenerBot, randomBot } from '../src/bot/bots';
import { playMatch } from '../src/bot/playMatch';
import { blankGame, put } from './helpers';

const end = { type: 'endTurn' } as const;

describe('cards', () => {
  it('has 32 cards with unique ids and a 64-card starter deck', () => {
    expect(CARDS).toHaveLength(32);
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(32);
    expect(starterDeck()).toHaveLength(64);
  });
  it('names a target whenever an effect needs one', () => {
    for (const card of CARDS) {
      const needs = card.effects.some((e) => 'who' in e && e.who === 'chosen');
      if (card.type === 'building') expect(needs).toBe(false);
      else expect(card.target !== 'none', card.id).toBe(needs);
    }
  });
});

describe('setup', () => {
  it('is fully decided by the seed', () => {
    expect(createGame({ seed: 7 })).toEqual(createGame({ seed: 7 }));
    expect(createGame({ seed: 7 })).not.toEqual(createGame({ seed: 8 }));
  });
  it('gives the first player a short turn and the second an extra card', () => {
    const { state } = createGame({ seed: 7, first: 1 });
    expect(state.active).toBe(1);
    expect(state.players[1].actions).toBe(RULES.firstTurnActions);
    expect(state.players[1].hand).toHaveLength(RULES.openingHand + 1);
    expect(state.players[0].hand).toHaveLength(RULES.openingHand + RULES.secondPlayerBonus);
    expect(applyAction(state, end).state.players[0].actions).toBe(RULES.actionsPerTurn);
  });
  it('gives each player one lane of each terrain', () => {
    for (const p of createGame({ seed: 3 }).state.players) {
      expect(new Set(p.lanes.map((l) => l.terrain)).size).toBe(4);
    }
  });
});

describe('playing cards', () => {
  it('plants creatures only on their own terrain, and they arrive drowsy', () => {
    const s = blankGame();
    s.players[0].hand = ['turnip-brute'];
    expect(legalActions(s).filter((a) => a.type === 'play')).toEqual([{ type: 'play', hand: 0, lane: 0 }]);
    expect(() => applyAction(s, { type: 'play', hand: 0, lane: 1 })).toThrow(IllegalAction);
    const next = applyAction(s, { type: 'play', hand: 0, lane: 0 }).state;
    expect(next.players[0].lanes[0]!.creature).toMatchObject({ cardId: 'turnip-brute', drowsy: true });
    expect(next.players[0].actions).toBe(0);
  });
  it('sends a replaced creature to the discard', () => {
    const s = blankGame();
    put(s, 0, 0, 'mulch-mole');
    s.players[0].hand = ['worm-council'];
    expect(applyAction(s, { type: 'play', hand: 0, lane: 0 }).state.players[0].discard).toEqual(['mulch-mole']);
  });
  it('blocks cards you cannot afford', () => {
    const s = blankGame();
    s.players[0].hand = ['hard-frost'];
    s.players[0].actions = 1;
    expect(legalActions(s).some((a) => a.type === 'play')).toBe(false);
  });
  it('never changes the state it was given', () => {
    const s = blankGame();
    put(s, 0, 0, 'turnip-brute');
    put(s, 1, 0, 'mulch-mole');
    const before = structuredClone(s);
    applyAction(s, { type: 'spark', lane: 0 });
    applyAction(s, end);
    expect(s).toEqual(before);
  });
});

describe('walking', () => {
  it('moves one lane, once per turn, and loses the home bonus', () => {
    const s = blankGame();
    put(s, 0, 0, 'turnip-brute');
    expect(attackOf(s.players[0].lanes[0]!, s.players[1].lanes[0]!)).toBe(3 + RULES.homeAttack);
    expect(() => applyAction(s, { type: 'walk', from: 0, to: 2 })).toThrow(IllegalAction);
    const next = applyAction(s, { type: 'walk', from: 0, to: 1 }).state;
    expect(attackOf(next.players[0].lanes[1]!, next.players[1].lanes[1]!)).toBe(3);
    expect(legalActions(next).some((a) => a.type === 'walk')).toBe(false);
  });
  it('swaps with a friend in the way', () => {
    const s = blankGame();
    put(s, 0, 0, 'turnip-brute');
    put(s, 0, 1, 'pane-fox');
    const { lanes } = applyAction(s, { type: 'walk', from: 0, to: 1 }).state.players[0];
    expect([lanes[0]!.creature?.cardId, lanes[1]!.creature?.cardId]).toEqual(['pane-fox', 'turnip-brute']);
  });
  it('Midnight Stroll grants a second walk and a boost that wears off', () => {
    const s = blankGame();
    put(s, 0, 0, 'turnip-brute');
    s.players[0].hand = ['midnight-stroll'];
    const next = applyAction(s, { type: 'play', hand: 0, lane: 0 }).state;
    expect(next.players[0].walks).toBe(2);
    expect(attackOf(next.players[0].lanes[0]!, next.players[1].lanes[0]!)).toBe(6);
    expect(applyAction(next, end).state.players[0].lanes[0]!.creature!.boost).toBe(0);
  });
});

describe('sparks and effects', () => {
  it('spark replaces the attack', () => {
    const s = blankGame();
    put(s, 0, 1, 'pane-fox');
    const sparked = applyAction(s, { type: 'spark', lane: 1 }).state;
    expect(sparked.players[1].health).toBe(23);
    expect(() => applyAction(sparked, { type: 'spark', lane: 1 })).toThrow(IllegalAction);
    expect(applyAction(sparked, end).state.players[1].health).toBe(23);
  });
  it('drowsy creatures miss their next turn, then wake', () => {
    const s = blankGame();
    put(s, 0, 2, 'moth-witch');
    put(s, 1, 0, 'turnip-brute');
    let next = applyAction(s, { type: 'spark', lane: 2, target: 0 }).state;
    next = applyAction(next, end).state;
    expect(legalActions(next).some((a) => a.type === 'spark')).toBe(false);
    next = applyAction(next, end).state;
    expect(next.players[0].health).toBe(25);
    expect(next.players[1].lanes[0]!.creature!.drowsy).toBe(false);
  });
  it('shoves into an empty lane only', () => {
    const s = blankGame();
    put(s, 0, 3, 'newt-bailiff');
    put(s, 1, 0, 'mulch-mole');
    const moved = applyAction(s, { type: 'spark', lane: 3, target: 0 }).state;
    expect(moved.players[1].lanes[1]!.creature?.cardId).toBe('mulch-mole');
    put(s, 1, 1, 'pane-fox');
    const stuck = applyAction(s, { type: 'spark', lane: 3, target: 0 }).state;
    expect(stuck.players[1].lanes[0]!.creature?.cardId).toBe('mulch-mole');
  });
  it('removes the dead and never heals past full', () => {
    const s = blankGame();
    put(s, 0, 2, 'restless-scarecrow');
    put(s, 1, 0, 'pane-fox', { damage: 1 });
    put(s, 1, 1, 'mulch-mole');
    const { lanes, discard } = applyAction(s, { type: 'spark', lane: 2 }).state.players[1];
    expect(lanes[0]!.creature).toBeNull();
    expect(discard).toEqual(['pane-fox']);
    expect(healthOf(lanes[1]!.creature!)).toBe(3);

    const h = blankGame();
    put(h, 0, 0, 'worm-council');
    h.players[0].health = 24;
    expect(applyAction(h, { type: 'spark', lane: 0 }).state.players[0].health).toBe(25);
  });
  it('buildings work at the start of their owner\'s turn', () => {
    const s = blankGame();
    s.players[1].lanes[0]!.building = 'bottle-hive';
    s.players[1].lanes[1]!.building = 'potting-shed';
    s.players[1].lanes[2]!.building = 'rain-barrel';
    s.players[1].health = 20;
    put(s, 0, 0, 'mulch-mole', { drowsy: true });
    put(s, 1, 1, 'cucumber-colonel', { damage: 4 });
    const next = applyAction(s, end).state;
    expect(next.players[0].lanes[0]!.creature!.damage).toBe(1);
    expect(next.players[1].lanes[1]!.creature!.damage).toBe(1);
    expect(next.players[1].health).toBe(21);
  });
});

describe('combat', () => {
  it('trades blows at the same moment; empty lanes hurt the gardener', () => {
    const s = blankGame();
    put(s, 0, 0, 'pane-fox'); // 3 attack away from home
    put(s, 1, 0, 'worm-council'); // 3 health, 3 attack at home
    put(s, 0, 3, 'heron-magistrate'); // 4 attack at home
    const next = applyAction(s, end).state;
    expect(next.players[0].lanes[0]!.creature).toBeNull();
    expect(next.players[1].lanes[0]!.creature).toBeNull();
    expect(next.players[1].health).toBe(21);
  });
  it('Moondial adds attack', () => {
    const s = blankGame();
    put(s, 0, 0, 'pane-fox');
    s.players[0].lanes[0]!.building = 'moondial';
    expect(attackOf(s.players[0].lanes[0]!, s.players[1].lanes[0]!)).toBe(4);
  });
  it('ends the match at zero health', () => {
    const s = blankGame();
    put(s, 0, 1, 'pane-fox');
    s.players[1].health = 2;
    const { state, events } = applyAction(s, { type: 'spark', lane: 1 });
    expect(state.winner).toBe(0);
    expect(events.at(-1)).toEqual({ type: 'gameOver', winner: 0 });
    expect(legalActions(state)).toEqual([]);
  });
});

describe('drawing', () => {
  it('burns cards over the hand limit', () => {
    const s = blankGame();
    s.players[1].hand = Array(RULES.handLimit).fill('slug-rain');
    const { state, events } = applyAction(s, end);
    expect(state.players[1].hand).toHaveLength(RULES.handLimit);
    expect(events.some((e) => e.type === 'cardBurned')).toBe(true);
  });
  it('an empty deck hurts more each time', () => {
    const s = blankGame();
    s.players[0].deck = [];
    s.players[0].hand = ['second-helping'];
    expect(applyAction(s, { type: 'play', hand: 0 }).state.players[0].health).toBe(25 - 1 - 2);
  });
});

describe('whole matches', () => {
  it('random bots always finish, with every card accounted for', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { winner, players } = playMatch({ seed }, [randomBot(seed), randomBot(seed + 999)]);
      expect(winner).not.toBeNull();
      for (const p of players) {
        const board = p.lanes.reduce((n, l) => n + (l.creature ? 1 : 0) + (l.building ? 1 : 0), 0);
        expect(p.deck.length + p.hand.length + p.discard.length + board).toBe(64);
      }
    }
  });
  it('the gardener bot beats the random bot nearly every time', () => {
    let wins = 0;
    for (let seed = 1; seed <= 50; seed++) {
      if (playMatch({ seed, first: (seed % 2) as 0 | 1 }, [gardenerBot, randomBot(seed)]).winner === 0) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(47);
  });
  it('the gardener bot does not peek at the deck', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { state } = createGame({ seed });
      const reordered = structuredClone(state);
      reordered.players[0].deck.reverse();
      reordered.players[1].deck.reverse();
      reordered.players[1].hand = [...reordered.players[1].hand].reverse();
      expect(gardenerBot(reordered)).toEqual(gardenerBot(state));
    }
  });
});
