import { describe, expect, it } from 'vitest';
import { snapBendpoint } from './bendSnap.ts';

describe('bendpoint snapping', () => {
  const source = { x: 100, y: 127.5 }; // element centre (55px high box)
  const next = { x: 400, y: 300 };

  it('snaps onto the horizontal line through a neighbour, keeping its exact coordinate', () => {
    const r = snapBendpoint({ x: 250.4, y: 131 }, [source, next], 8);
    expect(r?.point).toEqual({ x: 250, y: 127.5 });
    expect(r?.guides).toEqual([[{ x: 250, y: 127.5 }, source]]);
  });

  it('snaps both axes to different neighbours (a right-angle corner)', () => {
    const r = snapBendpoint({ x: 395, y: 124 }, [source, next], 8);
    expect(r?.point).toEqual({ x: 400, y: 127.5 });
    expect(r?.guides).toHaveLength(2);
  });

  it('picks the nearer neighbour and leaves far points alone', () => {
    expect(snapBendpoint({ x: 250, y: 200 }, [source, next], 8)).toBeNull();
    expect(snapBendpoint({ x: 104, y: 200 }, [source, { x: 98, y: 0 }], 8)?.point.x).toBe(100);
  });
});
