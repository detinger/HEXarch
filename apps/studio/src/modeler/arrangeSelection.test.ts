import { describe, expect, it } from 'vitest';
import { alignItems, boundsOfBoxes, distributeItems } from './arrangeSelection.ts';

const items = [
  { id: 'a', box: { x: 10, y: 0, w: 120, h: 55 } },
  { id: 'b', box: { x: 200, y: 40, w: 80, h: 40 } },
  { id: 'c', box: { x: 400, y: 10, w: 120, h: 55 } },
];

describe('align and distribute a selection', () => {
  it('computes the common bounds', () => {
    expect(boundsOfBoxes(items.map((i) => i.box))).toEqual({ x: 10, y: 0, w: 510, h: 80 });
  });

  it('aligns edges and centres, moving only what has to move', () => {
    expect(alignItems(items, 'left')).toEqual({ b: { x: 10, y: 40 }, c: { x: 10, y: 10 } });
    expect(alignItems(items, 'top')).toEqual({ b: { x: 200, y: 0 }, c: { x: 400, y: 0 } });
    // Middle of the bounds (0..80) is 40: a 55-high box goes to 12.5, the 40-high one to 20.
    expect(alignItems(items, 'middle')).toEqual({ a: { x: 10, y: 12.5 }, b: { x: 200, y: 20 }, c: { x: 400, y: 12.5 } });
    expect(alignItems(items, 'right')).toEqual({ a: { x: 400, y: 0 }, b: { x: 440, y: 40 } });
    expect(alignItems([items[0]], 'left')).toEqual({});
  });

  it('distributes with equal gaps, keeping the outer items in place', () => {
    // Span 10..520 = 510, boxes 320 wide in total → two gaps of 95: b moves to x = 10 + 120 + 95 = 225.
    expect(distributeItems(items, 'horizontal')).toEqual({ b: { x: 225, y: 40 } });
    expect(distributeItems(items.slice(0, 2), 'horizontal')).toEqual({});
  });
});
