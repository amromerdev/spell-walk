export interface Box { x: number; y: number; w: number; h: number }

export interface Layout {
  portrait: boolean;
  width: number;
  height: number;
  /** Indexed by player: 0 is you, 1 is the rival. */
  bars: [Box, Box];
  lanes: [Box[], Box[]];
  hand: Box[];
  detail: Box;
  log: Box | null;
  buttons: Box;
}

const row = (x: number, y: number, w: number, h: number, gap: number, n: number): Box[] =>
  Array.from({ length: n }, (_, i) => ({ x: x + i * (w + gap), y, w, h }));

export function landscape(): Layout {
  return {
    portrait: false, width: 1280, height: 800,
    bars: [{ x: 20, y: 554, w: 880, h: 36 }, { x: 20, y: 8, w: 880, h: 36 }],
    lanes: [row(20, 306, 214, 240, 8, 4), row(20, 52, 214, 240, 8, 4)],
    hand: row(20, 598, 119, 190, 7.8, 7),
    detail: { x: 920, y: 8, w: 340, h: 284 },
    log: { x: 920, y: 306, w: 340, h: 284 },
    buttons: { x: 920, y: 598, w: 340, h: 190 },
  };
}

export function portrait(): Layout {
  return {
    portrait: true, width: 720, height: 1280,
    bars: [{ x: 12, y: 548, w: 696, h: 40 }, { x: 12, y: 8, w: 696, h: 40 }],
    lanes: [row(12, 302, 168, 240, 8, 4), row(12, 54, 168, 240, 8, 4)],
    hand: [...row(12, 594, 168, 150, 8, 4), ...row(12, 750, 168, 150, 8, 4)],
    detail: { x: 12, y: 908, w: 696, h: 208 },
    log: null,
    buttons: { x: 12, y: 1124, w: 696, h: 146 },
  };
}
