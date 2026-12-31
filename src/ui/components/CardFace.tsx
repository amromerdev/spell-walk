import { getCard, type Card, type Terrain } from '../../engine';
import { linesOf, type Line } from '../../game/words';
import { artFor } from '../art';
import { hash, sealClip } from '../lino';
import { cx, Glyph, Lino } from './Lino';

export const TERRAIN_NAME: Record<Terrain, string> = {
  compost: 'Compost', glasshouse: 'Glasshouse', bramble: 'Bramble', pond: 'Pond',
};

const SHAPE = { creature: 'arch', spell: 'scroll', building: 'block' } as const;
const SEAL = sealClip();

/** Colour classes: the kind of card, then its terrain's ink on top if it has one. */
export const toneOf = (card: Card): string => cx(`k-${card.type}`, card.terrain && `t-${card.terrain}`);

export const kindOf = (card: Card): string =>
  card.type === 'creature' ? `${TERRAIN_NAME[card.terrain]} creature` : card.type === 'building' ? 'Building, any lane' : 'Spell';

/** When it happens: always a dark badge with a picture and a word. */
export const Trigger = ({ line }: { line: Line }) => <b className="trigger"><Glyph id={line.icon} />{line.trigger}</b>;

/** Numbers and keywords stand out, so the eye can skip the rest. */
function Words({ text }: { text: string }) {
  return <>{text.split(/([+−]?\d+(?: (?:DMG|ATK|WALK))?|\b(?:DROWSY|SHIELD|SWAP)\b)/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}

/** A card's rules: trigger, then what it does. */
export function Rules({ id }: { id: string }) {
  return (
    <>
      {linesOf(id).map((line) => (
        <span className="rule" key={line.trigger}>
          <Trigger line={line} /> <Words text={line.text} />
        </span>
      ))}
    </>
  );
}

/** The printed front of a card. `big` spells the rules out; small ones carry them in two words. */
export function CardFace({ id, big = false, dim = false }: { id: string; big?: boolean; dim?: boolean }) {
  const card = getCard(id);
  const art = artFor(id);
  const line = linesOf(id)[0];
  // Longer spells need the room the word "Spell" would take, and the scroll says that already.
  const crowded = card.type === 'spell' && (big || (!!line && line.short.length > 1));
  return (
    <Lino seed={hash(id)} shape={SHAPE[card.type]} className={cx('card', toneOf(card), big && 'is-big', dim && 'is-dim')} ink="card-paper">
      <span className="card-cost" style={card.type === 'spell' ? { clipPath: SEAL } : undefined}>{card.cost}</span>
      <span className="card-kind"><Glyph id={card.type === 'creature' ? `t-${card.terrain}` : `ui-${card.type}`} /></span>
      <Lino seed={hash(id) + 7} radius={7} className="card-art" ink="card-art-ink">
        {art ? <img src={art} alt="" draggable={false} /> : <Glyph id={id} />}
      </Lino>
      <span className="card-name">{card.name}</span>
      {big ? <span className="card-text"><Rules id={id} /></span>
        : line && line.short.map((words, i) => <span className="card-short" key={words}>{i === 0 && <Glyph id={line.icon} />}{words}</span>)}
      {!crowded && <span className="card-foot">
        {card.type === 'creature' ? (
          <>
            <span className="chip atk"><Glyph id="ui-attack" />{card.attack}</span>
            <span className="chip hp"><Glyph id="ui-health" />{card.health}</span>
          </>
        ) : card.type === 'building' ? (big ? 'Building · any lane' : 'Building') : 'Spell'}
      </span>}
    </Lino>
  );
}

export function CardBack({ seed }: { seed: number }) {
  return <Lino seed={seed} radius={4} cuts={2} className="card card-back" ink="card-back-ink" />;
}
