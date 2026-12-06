import { describe, expect, it } from 'vitest';
import { selectionFocus } from './selectionFocus.ts';

// a → b, b → j (junction), j → c, j → d; e stands alone inside container g; f is unrelated.
const view = {
  nodes: [
    { id: 'na', conceptId: 'a' },
    { id: 'nb', conceptId: 'b' },
    { id: 'nj', conceptId: 'j' },
    { id: 'nc', conceptId: 'c' },
    { id: 'nd', conceptId: 'd' },
    { id: 'ng', conceptId: 'g' },
    { id: 'ne', conceptId: 'e', parentId: 'ng' },
    { id: 'nf', conceptId: 'f' },
  ],
  connections: [
    { id: 'c1', relationshipId: 'r1', sourceNodeId: 'na', targetNodeId: 'nb' },
    { id: 'c2', relationshipId: 'r2', sourceNodeId: 'nb', targetNodeId: 'nj' },
    { id: 'c3', relationshipId: 'r3', sourceNodeId: 'nj', targetNodeId: 'nc' },
    { id: 'c4', relationshipId: 'r4', sourceNodeId: 'nj', targetNodeId: 'nd' },
    { id: 'c5', relationshipId: 'r5', sourceNodeId: 'nf', targetNodeId: 'ne' },
  ],
};
const junction = (id: string) => id === 'nj';
const sorted = (f: ReturnType<typeof selectionFocus>) => f && { nodes: [...f.nodeIds].sort(), connections: [...f.connectionIds].sort() };

describe('selection focus', () => {
  it('is off without a selection in the view', () => {
    expect(selectionFocus(view, new Set(), junction)).toBeNull();
    expect(selectionFocus(view, new Set(['elsewhere']), junction)).toBeNull();
  });

  it('keeps an element, its connections and their other ends', () => {
    expect(sorted(selectionFocus(view, new Set(['a']), junction))).toEqual({ nodes: ['na', 'nb'], connections: ['c1'] });
  });

  it('passes through junctions to the connections beyond them', () => {
    expect(sorted(selectionFocus(view, new Set(['b']), junction))).toEqual({ nodes: ['na', 'nb', 'nc', 'nd', 'nj'], connections: ['c1', 'c2', 'c3', 'c4'] });
  });

  it('keeps the containers around focused elements, and the children of a selected container', () => {
    expect(sorted(selectionFocus(view, new Set(['f']), junction))).toEqual({ nodes: ['ne', 'nf', 'ng'], connections: ['c5'] });
    expect(sorted(selectionFocus(view, new Set(['g']), junction))).toEqual({ nodes: ['ne', 'ng'], connections: [] });
  });

  it('keeps a selected connection and its two ends', () => {
    expect(sorted(selectionFocus(view, new Set(['r1']), junction))).toEqual({ nodes: ['na', 'nb'], connections: ['c1'] });
  });

  it('is off when the focus would take in the whole view', () => {
    expect(selectionFocus(view, new Set(['b', 'f']), junction)).toBeNull();
  });
});
