/** Smart guides for dragged elements: snap onto the edges and centres of other elements. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Guide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** How close, in screen pixels, an edge or centre must come to another element's to snap onto it. */
export const ALIGN_SNAP_PX = 6;

type Axis = 'x' | 'y';
// Centre first: on a tie it wins, because centre alignment is what makes connections run straight.
const KINDS = ['centre', 'start', 'end'] as const;

const lineOf = (b: Box, axis: Axis, kind: (typeof KINDS)[number]) => {
  const p = axis === 'x' ? b.x : b.y;
  const s = axis === 'x' ? b.w : b.h;
  return kind === 'start' ? p : kind === 'centre' ? p + s / 2 : p + s;
};

/**
 * Offset that brings `moving` into line with the nearest edge or centre (same kind: left with left,
 * centre with centre…) of any of `others`, per axis, within `tolerance` flow units; plus the guides to
 * draw through every element that shares the chosen line afterwards. Zero offset and no guides when
 * nothing is near.
 */
export function alignBox(moving: Box, others: Box[], tolerance: number): { dx: number; dy: number; guides: Guide[] } {
  const pick = (axis: Axis) => {
    let best: { d: number; kind: (typeof KINDS)[number]; line: number } | null = null;
    for (const kind of KINDS) {
      const mine = lineOf(moving, axis, kind);
      for (const o of others) {
        const line = lineOf(o, axis, kind);
        const d = line - mine;
        if (Math.abs(d) <= tolerance && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, kind, line };
      }
    }
    return best;
  };
  const bx = pick('x');
  const by = pick('y');
  const dx = bx?.d ?? 0;
  const dy = by?.d ?? 0;
  const snapped = { ...moving, x: moving.x + dx, y: moving.y + dy };
  const guides: Guide[] = [];
  if (bx) {
    const along = [snapped, ...others.filter((o) => Math.abs(lineOf(o, 'x', bx.kind) - bx.line) < 0.5)];
    guides.push({ x1: bx.line, x2: bx.line, y1: Math.min(...along.map((b) => b.y)), y2: Math.max(...along.map((b) => b.y + b.h)) });
  }
  if (by) {
    const along = [snapped, ...others.filter((o) => Math.abs(lineOf(o, 'y', by.kind) - by.line) < 0.5)];
    guides.push({ y1: by.line, y2: by.line, x1: Math.min(...along.map((b) => b.x)), x2: Math.max(...along.map((b) => b.x + b.w)) });
  }
  return { dx, dy, guides };
}
