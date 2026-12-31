import { getCard, type Card, type Effect, type Who } from '../engine';

/**
 * Every word of rules text on every card is made here, from the same data the
 * engine runs, so a card cannot say one thing and do another. The grammar never
 * changes: TRIGGER: VERB TARGET.
 */
export type TriggerName = 'Spark' | 'On walk' | 'On death' | 'Cast' | 'Turn start' | 'Lane aura' | 'Walk-in' | 'Death here';

export interface Line {
  trigger: TriggerName;
  icon: string;
  /** Verb and target, as short as it can be said. */
  text: string;
  /** Each effect in two or three words, for places with no room, such as a card in a hand. */
  short: string[];
}

const ICON: Record<TriggerName, string> = {
  Spark: 'ui-spark', 'On walk': 'ui-walk', 'On death': 'ui-death', Cast: 'ui-spell',
  'Turn start': 'ui-dawn', 'Lane aura': 'ui-aura', 'Walk-in': 'ui-walkin', 'Death here': 'ui-death',
};

/** What each trigger means, for the card's close-up. */
export const TRIGGER_HELP: Record<TriggerName, string> = {
  Spark: 'Use it on your turn instead of attacking.',
  'On walk': 'Happens each time it takes a walk.',
  'On death': 'Happens when it falls.',
  Cast: 'Happens once, right away.',
  'Turn start': 'Happens at the start of each of your turns.',
  'Lane aura': 'Always on while this stands.',
  'Walk-in': 'Happens when your creature walks into this lane.',
  'Death here': 'Happens when your creature falls in this lane.',
};

type Targeted = Extract<Effect, { who: Who }>;

function nameOf(who: Who, here: string): string {
  switch (who) {
    case 'chosen': return ''; // depends on the side, filled in by the caller
    case 'here': return here;
    case 'opposite': return 'opposing creature';
    case 'neighbours': return 'creatures beside it';
    case 'allies': return 'your other creatures';
    case 'allAllies': return 'all your creatures';
    case 'enemies': return 'all enemies';
  }
}

function phrase(e: Effect, target: string): string {
  switch (e.op) {
    case 'damage': return `Deal ${e.amount} DMG to ${target}`;
    case 'heal': return `Heal ${target} by ${e.amount}`;
    case 'boost': return target === 'itself' ? `Gain +${e.amount} ATK this turn` : `Give ${target} +${e.amount} ATK this turn`;
    case 'drowse': return `Make ${target} DROWSY`;
    case 'wake': return `Wake ${target}`;
    case 'shield': return `SHIELD ${target}`;
    case 'shove': return `Push ${target} to an empty lane beside it`;
    case 'swap': return `SWAP ${target} one lane left`;
    case 'damagePlayer': return `Deal ${e.amount} DMG to rival gardener`;
    case 'healPlayer': return `Gain ${e.amount} health`;
    case 'draw': return `Draw ${e.amount} card${e.amount === 1 ? '' : 's'}`;
    case 'extraWalk': return `Gain +${e.amount} WALK`;
  }
}

function brief(e: Effect): string {
  switch (e.op) {
    case 'damage': return `${e.amount} DMG`;
    case 'damagePlayer': return `${e.amount} DMG`;
    case 'heal': return `Heal ${e.amount}`;
    case 'healPlayer': return `Heal ${e.amount}`;
    case 'boost': return `+${e.amount} ATK`;
    case 'drowse': return 'Drowsy';
    case 'wake': return 'Wake';
    case 'shield': return 'Shield';
    case 'shove': return 'Push';
    case 'swap': return 'Swap';
    case 'draw': return `Draw ${e.amount}`;
    case 'extraWalk': return `+${e.amount} walk`;
  }
}

function sentences(effects: Effect[], chosen: string, here: string): string {
  let last: Who | null = null;
  return effects.map((e) => {
    if (!('who' in e)) return `${phrase(e, '')}.`;
    const { who } = e as Targeted;
    const again = who === last;
    last = who;
    const target = again ? (who === 'enemies' || who === 'allies' || who === 'allAllies' ? 'them' : 'it') : who === 'chosen' ? chosen : nameOf(who, here);
    return `${phrase(e, target)}.`;
  }).join(' ');
}

const cache = new Map<string, Line[]>();

export function linesOf(id: string): Line[] {
  let lines = cache.get(id);
  if (!lines) cache.set(id, lines = write(getCard(id)));
  return lines;
}

function write(card: Card): Line[] {
  const line = (trigger: TriggerName, effects: Effect[], here: string): Line => {
    const chosen = 'target' in card && card.target === 'ally' ? 'an ally' : 'an enemy';
    return { trigger, icon: ICON[trigger], text: sentences(effects, chosen, here), short: effects.map(brief) };
  };
  if (card.type === 'spell') return [line('Cast', card.effects, '')];
  if (card.type === 'creature') {
    return [
      ...(card.effects.length ? [line('Spark', card.effects, 'itself')] : []),
      ...(card.onWalk ? [line('On walk', card.onWalk, 'itself')] : []),
      ...(card.onDeath ? [line('On death', card.onDeath, 'itself')] : []),
    ];
  }
  if (card.aura) {
    const { attack, opposite } = card.aura;
    const [n, target] = attack ? [attack, 'your creature here'] : [opposite!, 'opposing creature'];
    const amount = `${n > 0 ? '+' : '−'}${Math.abs(n)} ATK`;
    return [{ trigger: 'Lane aura', icon: ICON['Lane aura'], text: `${amount} to ${target}.`, short: [amount] }];
  }
  const trigger = card.trigger === 'walkIn' ? 'Walk-in' : card.trigger === 'deathHere' ? 'Death here' : 'Turn start';
  return [line(trigger, card.effects, 'your creature here')];
}

/** The whole rule as one plain sentence, for screen readers and logs. */
export const textOf = (id: string): string => linesOf(id).map((l) => `${l.trigger}: ${l.text}`).join(' ');
