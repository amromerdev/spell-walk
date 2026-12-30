/**
 * The tilted table. The ground is one real 3D plane in CSS; the pieces stand
 * upright on a flat layer in front of it. Both are placed from the numbers
 * here, so they always line up, and the pieces keep plain screen coordinates
 * for walking, lunging, dragging and tapping.
 *
 * Lengths up and down are shares of the board box's height, lengths across are
 * shares of its width. Because the camera distance is also a share of the
 * height, nothing here depends on the shape of the box.
 */
export interface Tilt {
  /** How far the table leans back, in degrees. */
  deg: number;
  /** Camera distance, in box heights. Smaller is more dramatic. */
  eye: number;
  /** Height of the camera's eye line, 0 at the top of the box. */
  horizon: number;
  /** Where the far and near edges of the table land on screen. */
  top: number;
  bottom: number;
  /** Width of the near edge. */
  width: number;
}

/** The TV is seen from a sofa and has room to spare. A phone in the hand needs every pixel. */
export const TILTS = {
  tv: { deg: 38, eye: 2.0, horizon: -0.25, top: 0.17, bottom: 0.885, width: 0.985 },
  hand: { deg: 30, eye: 2.6, horizon: -0.3, top: 0.1, bottom: 0.965, width: 0.99 },
  /** One garden on its own, for tutorial pages about your side only. */
  half: { deg: 30, eye: 2.6, horizon: -0.3, top: 0.16, bottom: 0.94, width: 0.99 },
} satisfies Record<string, Tilt>;
export type TiltName = keyof typeof TILTS;

/** How the table's depth is shared out, from the near edge (0) to the far edge (1). */
const BANDS = {
  both: { near: [0.015, 0.435], path: [0.45, 0.545], far: [0.56, 0.985] },
  half: { near: [0.03, 0.97], path: [0.97, 0.97], far: [0.97, 0.97] },
} as const;

/** How far back from the front of its plot a creature stands. */
const FOOT = 0.3;

export interface Box { left: number; top: number; width: number; height: number }

export interface Table {
  plane: { left: number; width: number; bottom: number; length: number };
  /** Depth bands as shares of the plane, for laying out the ground. */
  bands: { near: readonly [number, number]; path: readonly [number, number]; far: readonly [number, number] };
  /** Screen boxes for the plots, by player then lane. */
  plots: [Box[], Box[]];
  path: { y: number; height: number; x: number[] };
  /** Size of things on the far row compared with the near edge. */
  scale: (depth: number) => number;
  y: (depth: number) => number;
}

export function tableFor(name: TiltName): Table {
  const tilt = TILTS[name];
  const { eye, horizon, top, bottom, width } = tilt;
  const sin = Math.sin((tilt.deg * Math.PI) / 180);
  const cos = Math.cos((tilt.deg * Math.PI) / 180);
  // How long the plane must be for its far edge to land on `top`.
  const length = (eye * (bottom - top)) / ((top - horizon) * sin + eye * cos);
  const scale = (depth: number) => eye / (eye + depth * length * sin);
  const y = (depth: number) => horizon + (bottom - depth * length * cos - horizon) * scale(depth);
  const x = (lanes: number, depth: number) => 0.5 + (lanes / 4) * width * scale(depth);

  const bands = name === 'half' ? BANDS.half : BANDS.both;
  const row = ([front, back]: readonly [number, number]): Box[] => {
    const foot = front + (back - front) * FOOT;
    return [0, 1, 2, 3].map((i) => ({
      left: x(i - 2, foot), width: (width * scale(foot)) / 4, top: y(back), height: y(front) - y(back),
    }));
  };
  const middle = (bands.path[0] + bands.path[1]) / 2;
  return {
    plane: { left: (1 - width) / 2, width, bottom: 1 - bottom, length },
    bands,
    plots: [row(bands.near), row(bands.far)],
    path: { y: y(middle), height: y(bands.path[0]) - y(bands.path[1]), x: [0, 1, 2, 3].map((i) => x(i - 1.5, middle)) },
    scale,
    y,
  };
}
