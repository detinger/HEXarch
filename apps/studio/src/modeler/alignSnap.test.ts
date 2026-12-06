import { describe, expect, it } from 'vitest';
import { alignBox } from './alignSnap.ts';

describe('smart guides', () => {
  const other = { x: 100, y: 100, w: 120, h: 55 };

  it('snaps centres together so a connection between them runs straight', () => {
    // A same-sized box 4px below: its middle snaps onto the other's middle.
    const r = alignBox({ x: 400, y: 104, w: 120, h: 55 }, [other], 6);
    expect(r).toMatchObject({ dx: 0, dy: -4 });
    expect(r.guides).toEqual([{ y1: 127.5, y2: 127.5, x1: 100, x2: 520 }]);
  });

  it('aligns centres of different sizes and left edges independently per axis', () => {
    const r = alignBox({ x: 103, y: 300, w: 80, h: 40 }, [other], 6);
    expect(r.dx).toBe(-3); // left with left
    expect(r.dy).toBe(0);
    const c = alignBox({ x: 400, y: 106, w: 80, h: 40 }, [other], 6);
    expect(c.dy).toBe(1.5); // middle 126 → 127.5
  });

  it('prefers the nearest line, extends guides through every aligned element, and ignores far ones', () => {
    const r = alignBox({ x: 101, y: 400, w: 120, h: 55 }, [other, { x: 100, y: 700, w: 120, h: 55 }], 6);
    expect(r.dx).toBe(-1);
    expect(r.guides[0]).toEqual({ x1: 160, x2: 160, y1: 100, y2: 755 });
    expect(alignBox({ x: 300, y: 300, w: 50, h: 50 }, [other], 6)).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});
