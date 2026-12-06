import type { Pt } from '@hexarch/archimate-renderer';

/** How close, in screen pixels, a dragged bendpoint must come to a neighbour's line to snap onto it. */
export const BEND_SNAP_PX = 8;

/**
 * Snaps a dragged bendpoint onto the vertical and/or horizontal line through the nearest neighbour
 * within `tolerance` (flow units). Snapped coordinates stay exact (an element centre may be x.5), so
 * the segment is truly straight. Returns null when nothing is near.
 */
export function snapBendpoint(p: Pt, neighbours: Pt[], tolerance: number): { point: Pt; guides: [Pt, Pt][] } | null {
  const nearest = (axis: 'x' | 'y') =>
    neighbours.filter((q) => Math.abs(q[axis] - p[axis]) <= tolerance).sort((a, b) => Math.abs(a[axis] - p[axis]) - Math.abs(b[axis] - p[axis]))[0];
  const qx = nearest('x');
  const qy = nearest('y');
  if (!qx && !qy) return null;
  const point = { x: qx ? qx.x : Math.round(p.x), y: qy ? qy.y : Math.round(p.y) };
  const guides: [Pt, Pt][] = [];
  if (qx) guides.push([point, qx]);
  if (qy) guides.push([point, qy]);
  return { point, guides };
}
