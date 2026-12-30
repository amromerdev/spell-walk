import { other, type PlayerId } from '../engine';
import { toCues, type Cue } from '../ui/fx/cues';
import { openingView, viewOf, type BoardView, type SideView } from '../ui/fx/view';
import type { Action } from '../engine';
import { activeSeat, packOf, seatsIn, shownSeat, teamOf, type Seat, type SeatedEvent, type Table } from './table';

/** Who a message is for: the TV (or anyone just watching), or a player in a seat. */
export type Viewer = 'tv' | Seat;

/**
 * The only place that decides who may see what. Everything sent to a screen is
 * built here on the server, so a hidden card never leaves it. A hidden card is
 * an empty id.
 *
 * Players always see their own team as side 0, at the bottom.
 */
export function viewFor(table: Table, viewer: Viewer): BoardView {
  const view = viewOf(table.game);
  view.seat = activeSeat(table);
  view.seats = seatsIn(table.mode).map((seat) => {
    const pack = packOf(table, seat);
    return { hand: pack.hand.length, deck: pack.deck.length };
  });
  for (const team of [0, 1] as const) seatSide(table, view, view.sides[team], team, viewer);
  return turned(view, viewer);
}

/** The board before the opening deal, for a match that is about to be animated from the start. */
export function openingFor(table: Table, viewer: Viewer): BoardView {
  const view = openingView(table.game);
  const full = seatsIn(table.mode).map((seat) => {
    const pack = packOf(table, seat);
    return { hand: 0, deck: pack.deck.length + pack.hand.length };
  });
  view.seat = table.order[0]!;
  view.seats = full;
  for (const team of [0, 1] as const) {
    seatSide(table, view, view.sides[team], team, viewer);
    view.sides[team].hand = [];
    view.sides[team].deck = full[view.sides[team].seat!]!.deck;
  }
  return turned(view, viewer);
}

function seatSide(table: Table, view: BoardView, side: SideView, team: PlayerId, viewer: Viewer): void {
  const own = viewer !== 'tv' && teamOf(viewer) === team;
  const seat = own ? viewer : shownSeat(table, team);
  const pack = packOf(table, seat);
  side.seat = seat;
  side.follow = !own;
  side.deck = pack.deck.length;
  side.hand = pack.hand.map((id) => ({ key: view.nextKey++, id: own ? id : '' }));
}

const isTurned = (viewer: Viewer): boolean => viewer !== 'tv' && teamOf(viewer) === 1;

function turned(view: BoardView, viewer: Viewer): BoardView {
  if (!isTurned(viewer)) return view;
  return {
    ...view, active: other(view.active), sides: [view.sides[1], view.sides[0]],
    winner: view.winner === 0 || view.winner === 1 ? other(view.winner) : view.winner,
  };
}

/** The cues for one step, before anyone's secrets are taken out. Never send these. */
export function stepCues(before: Table | null, action: Action | null, after: Table, events: SeatedEvent[]): Cue[] {
  const cues = toCues(before?.game ?? null, action, after.game, events.map((e) => e.event), events.map((e) => e.seat));
  const seat = before ? activeSeat(before) : undefined;
  for (const cue of cues) if (cue.seat === undefined && seat !== undefined) cue.seat = seat;
  return cues;
}

export function cuesFor(cues: Cue[], viewer: Viewer): Cue[] {
  return cues.map((original) => {
    const cue = structuredClone(original);
    // A drawn or burned card is its owner's business. Played cards are public.
    if ((cue.type === 'CARD_DRAWN' || cue.type === 'CARD_BURNED') && cue.seat !== viewer) cue.cardId = '';
    if (isTurned(viewer)) {
      if ('player' in cue) cue.player = other(cue.player);
      if (cue.type === 'COMBAT_STRIKE') for (const hit of cue.hits) hit.player = other(hit.player);
      if (cue.type === 'GAME_OVER' && cue.winner !== 'draw') cue.winner = other(cue.winner);
    }
    return cue;
  });
}
