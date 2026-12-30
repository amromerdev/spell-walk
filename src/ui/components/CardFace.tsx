import { getCard, type Terrain } from '../../engine';
import { artFor } from '../art';
import { hash } from '../lino';
import { cx, Glyph, Lino } from './Lino';

export const TERRAIN_NAME: Record<Terrain, string> = {
  compost: 'Compost', glasshouse: 'Glasshouse', bramble: 'Bramble', pond: 'Pond',
};

/** The printed front of a card. `big` adds the rules text, for the card shown centre stage. */
export function CardFace({ id, big = false, dim = false }: { id: string; big?: boolean; dim?: boolean }) {
  const card = getCard(id);
  const tone = card.type === 'creature' ? `t-${card.terrain}` : `k-${card.type}`;
  const art = artFor(id);
  return (
    <Lino seed={hash(id)} radius={9} className={cx('card', tone, big && 'is-big', dim && 'is-dim')} ink="card-paper">
      <span className="card-cost">{card.cost}</span>
      <span className="card-kind"><Glyph id={card.type === 'creature' ? `t-${card.terrain}` : `ui-${card.type}`} /></span>
      <Lino seed={hash(id) + 7} radius={7} className="card-art" ink="card-art-ink">
        {art ? <img src={art} alt="" draggable={false} /> : <Glyph id={id} />}
      </Lino>
      <span className="card-name">{card.name}</span>
      {big && <span className="card-text">{card.text}</span>}
      <span className="card-foot">
        {card.type === 'creature' ? (
          <>
            <span className="chip atk"><Glyph id="ui-attack" />{card.attack}</span>
            <span className="chip hp"><Glyph id="ui-health" />{card.health}</span>
          </>
        ) : card.type === 'building' ? 'Building' : 'Spell'}
      </span>
    </Lino>
  );
}

export function CardBack({ seed }: { seed: number }) {
  return <Lino seed={seed} radius={4} cuts={2} className="card card-back" ink="card-back-ink" />;
}
