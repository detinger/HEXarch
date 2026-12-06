/** Align and distribute for a multi-selection of elements (absolute boxes in, new positions out). */

import type { Box } from './alignSnap.ts';

export type AlignMode = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
export type DistributeAxis = 'horizontal' | 'vertical';
type Item = { id: string; box: Box };

/** Bounding box of the boxes. */
export function boundsOfBoxes(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

/**
 * Lines the items up on one edge or centre of their common bounds: left, centre, right (x) or top,
 * middle, bottom (y). Returns the new top-left position of every item that moves.
 */
export function alignItems(items: Item[], mode: AlignMode): Record<string, { x: number; y: number }> {
  if (items.length < 2) return {};
  const b = boundsOfBoxes(items.map((i) => i.box));
  const out: Record<string, { x: number; y: number }> = {};
  for (const { id, box } of items) {
    let { x, y } = box;
    if (mode === 'left') x = b.x;
    else if (mode === 'centre') x = b.x + b.w / 2 - box.w / 2;
    else if (mode === 'right') x = b.x + b.w - box.w;
    else if (mode === 'top') y = b.y;
    else if (mode === 'middle') y = b.y + b.h / 2 - box.h / 2;
    else y = b.y + b.h - box.h;
    x = Math.round(x * 2) / 2;
    y = Math.round(y * 2) / 2;
    if (x !== box.x || y !== box.y) out[id] = { x, y };
  }
  return out;
}

/**
 * Spreads the items so the gaps between neighbours are equal along the axis. The first and last
 * (by position) stay where they are; needs at least three items.
 */
export function distributeItems(items: Item[], axis: DistributeAxis): Record<string, { x: number; y: number }> {
  if (items.length < 3) return {};
  const pos = axis === 'horizontal' ? 'x' : 'y';
  const size = axis === 'horizontal' ? 'w' : 'h';
  const sorted = [...items].sort((a, b) => a.box[pos] + a.box[size] / 2 - (b.box[pos] + b.box[size] / 2));
  const first = sorted[0].box;
  const last = sorted[sorted.length - 1].box;
  const span = last[pos] + last[size] - first[pos];
  const gap = (span - sorted.reduce((s, i) => s + i.box[size], 0)) / (sorted.length - 1);
  const out: Record<string, { x: number; y: number }> = {};
  let at = first[pos];
  for (const { id, box } of sorted) {
    const v = Math.round(at);
    if (v !== box[pos]) out[id] = pos === 'x' ? { x: v, y: box.y } : { x: box.x, y: v };
    at += box[size] + gap;
  }
  return out;
}
