import { describe, expect, it } from 'vitest';
import {
  ARCHIMATE_32_TYPES,
  ARCHIMATE_4_ELEMENTS,
  MAPPING_32_TO_4,
  addConnectionToView,
  addElement,
  addNodeToView,
  addRelationship,
  canUndo,
  commit,
  CONTAINER_HEADER,
  CONTAINER_PAD,
  createProject,
  deleteFromModel,
  deleteImpact,
  descendantNodeIds,
  fitContainersToChildren,
  initHistory,
  parseProject,
  followBendpoints,
  moveNodesKeepingRoutes,
  redo,
  removeFromView,
  setNodeParent,
  snapshotHash,
  undo,
  updateNode,
  type Project,
} from '../src/index.ts';

function sample(): { p: Project; viewId: string } {
  let p = createProject({ name: 'Sample', id: 'prj-1', now: '2026-12-04T00:00:00.000Z' });
  const viewId = p.views[0].id;
  p = addElement(p, { id: 'a', type: 'business-actor', name: 'Clerk' }).project;
  p = addElement(p, { id: 'b', type: 'process', name: 'Handle claim', domainContext: 'business' }).project;
  p = addRelationship(p, { id: 'r1', type: 'assignment', source: 'a', target: 'b' }).project;
  p = addNodeToView(p, viewId, { id: 'n1', conceptId: 'a', x: 0, y: 0 }).project;
  p = addNodeToView(p, viewId, { id: 'n2', conceptId: 'b', x: 200, y: 0 }).project;
  p = addConnectionToView(p, viewId, { id: 'c1', relationshipId: 'r1', sourceNodeId: 'n1', targetNodeId: 'n2' }).project;
  return { p, viewId };
}

describe('provisional ArchiMate 4 inventory', () => {
  it('derives 42 element types from 60 C226 types via the public change list', () => {
    expect(ARCHIMATE_32_TYPES).toHaveLength(60);
    expect(ARCHIMATE_4_ELEMENTS).toHaveLength(42);
    expect(new Set(ARCHIMATE_4_ELEMENTS.map((t) => t.id)).size).toBe(42);
    // Every 3.2 type is mapped exactly once; mapped targets exist in the 4 inventory.
    expect(new Set(MAPPING_32_TO_4.map((m) => m.from)).size).toBe(60);
    const ids = new Set(ARCHIMATE_4_ELEMENTS.map((t) => t.id));
    for (const m of MAPPING_32_TO_4) if (m.to) expect(ids.has(m.to)).toBe(true);
    expect(MAPPING_32_TO_4.filter((m) => m.kind === 'removed').map((m) => m.from).sort()).toEqual(
      ['application-interaction', 'business-interaction', 'constraint', 'contract', 'gap', 'representation', 'technology-interaction'],
    );
  });

  it('marks nothing as reviewed in the pre-release build', () => {
    expect(ARCHIMATE_4_ELEMENTS.every((t) => t.status !== 'reviewed')).toBe(true);
  });
});

describe('model operations', () => {
  it('validates against the schema', () => {
    const { p } = sample();
    expect(parseProject(JSON.parse(JSON.stringify(p))).ok).toBe(true);
  });

  it('has two guidance modes; the former guided and standard modes read as beginner', () => {
    const { p } = sample();
    const read = (mode: unknown) => {
      const r = parseProject({ ...JSON.parse(JSON.stringify(p)), workspace: { guidanceMode: mode } });
      return r.ok ? r.project.workspace.guidanceMode : 'invalid';
    };
    expect(read('expert')).toBe('expert');
    expect(read('beginner')).toBe('beginner');
    expect(read('guided')).toBe('beginner');
    expect(read('standard')).toBe('beginner');
    expect(read(undefined)).toBe('beginner');
  });

  it('separates remove-from-view from delete-from-model', () => {
    const { p, viewId } = sample();
    const removed = removeFromView(p, viewId, ['n1']);
    expect(removed.views[0].nodes.map((n) => n.id)).toEqual(['n2']);
    expect(removed.views[0].connections).toHaveLength(0);
    expect(removed.elements.a).toBeDefined();
    expect(removed.relationships.r1).toBeDefined();

    const impact = deleteImpact(p, ['a']);
    expect(impact).toEqual({ elementIds: ['a'], relationshipIds: ['r1'], views: [{ viewId, viewName: 'Main view', nodeCount: 1, connectionCount: 1 }] });
    const deleted = deleteFromModel(p, ['a']);
    expect(deleted.elements.a).toBeUndefined();
    expect(deleted.relationships.r1).toBeUndefined();
    expect(deleted.views[0].nodes.map((n) => n.id)).toEqual(['n2']);
  });

  it('rejects connections whose endpoints do not show the relationship ends', () => {
    const { p, viewId } = sample();
    expect(() => addConnectionToView(p, viewId, { relationshipId: 'r1', sourceNodeId: 'n2', targetNodeId: 'n1' })).toThrow();
  });

  it('nests and un-nests view nodes without cycles', () => {
    const { p, viewId } = sample();
    const nested = setNodeParent(p, viewId, 'n2', 'n1');
    expect(nested.views[0].nodes.find((n) => n.id === 'n2')?.parentId).toBe('n1');
    expect(descendantNodeIds(nested.views[0], 'n1')).toEqual(['n2']);

    // A node cannot be nested inside itself or one of its own descendants.
    expect(() => setNodeParent(nested, viewId, 'n2', 'n2')).toThrow();
    expect(() => setNodeParent(nested, viewId, 'n1', 'n2')).toThrow();

    // Un-nesting drops the key entirely rather than leaving it undefined.
    const flat = setNodeParent(nested, viewId, 'n2', null);
    expect(Object.hasOwn(flat.views[0].nodes.find((n) => n.id === 'n2')!, 'parentId')).toBe(false);
  });

  it('grows a container to enclose its children but never shrinks it below a set size', () => {
    const { p, viewId } = sample(); // n1 at (0,0,120,55), n2 at (200,0,120,55)
    let next = setNodeParent(p, viewId, 'n2', 'n1');
    next = fitContainersToChildren(next, viewId, ['n2']);
    // Grows to the union of n1's own box and n2 + padding/header; never smaller than either.
    expect(next.views[0].nodes.find((n) => n.id === 'n1')).toMatchObject({ x: 0, y: -CONTAINER_HEADER, w: 200 + 120 + CONTAINER_PAD, h: 55 + CONTAINER_HEADER + CONTAINER_PAD });
    // Children keep their absolute positions.
    expect(next.views[0].nodes.find((n) => n.id === 'n2')).toMatchObject({ x: 200, y: 0, w: 120, h: 55 });

    // A hand-set larger size (room to drop more in) is kept: fitting only grows, never shrinks.
    let big = updateNode(next, viewId, 'n1', { x: -50, y: -50, w: 600, h: 400 });
    big = fitContainersToChildren(big, viewId, ['n2']);
    expect(big.views[0].nodes.find((n) => n.id === 'n1')).toMatchObject({ x: -50, y: -50, w: 600, h: 400 });
  });
});

describe('transactional history', () => {
  it('undoes graph and view changes as one step and leaves no partial objects on failure', () => {
    const { p, viewId } = sample();
    let h = initHistory(p);
    h = commit(h, 'Add element', (q) => {
      const r = addElement(q, { id: 'c', type: 'service', name: 'Claims service' });
      return addNodeToView(r.project, viewId, { conceptId: 'c', x: 400, y: 0 }).project;
    });
    expect(h.present.elements.c).toBeDefined();
    expect(h.present.views[0].nodes).toHaveLength(3);
    expect(h.present.revision).toBe(1);
    h = undo(h);
    expect(h.present.elements.c).toBeUndefined();
    expect(h.present.views[0].nodes).toHaveLength(2);
    h = redo(h);
    expect(h.present.views[0].nodes).toHaveLength(3);

    const before = h;
    expect(() =>
      commit(h, 'Broken', (q) => {
        const r = addElement(q, { id: 'd', type: 'service' });
        return addRelationship(r.project, { type: 'serving', source: 'd', target: 'missing' }).project;
      }),
    ).toThrow();
    expect(h).toBe(before);
    expect(h.present.elements.d).toBeUndefined();
    expect(canUndo(h)).toBe(true);
  });

  it('hashes the semantic snapshot deterministically regardless of key order', async () => {
    const { p } = sample();
    const reordered = JSON.parse(JSON.stringify({ views: p.views, relationships: p.relationships, elements: p.elements, edition: p.edition }));
    expect(await snapshotHash(p)).toBe(await snapshotHash(reordered));
  });
});

describe('routes follow moved elements', () => {
  const src = { x: 60, y: 27.5 };
  const tgt = { x: 300, y: 200 };
  const L = [{ x: 300, y: 27.5 }]; // horizontal out of the source, vertical into the target

  it('keeps an L-shaped route square when either end moves', () => {
    expect(followBendpoints(L, { from: src, to: { x: 60, y: 47.5 } }, { from: tgt, to: tgt })).toEqual([{ x: 300, y: 47.5 }]);
    expect(followBendpoints(L, { from: src, to: src }, { from: tgt, to: { x: 340, y: 200 } })).toEqual([{ x: 340, y: 27.5 }]);
  });

  it('moves the whole route when both ends move together, and leaves unaligned bendpoints alone', () => {
    const d = { from: src, to: { x: 70, y: 37.5 } };
    expect(followBendpoints(L, d, { from: tgt, to: { x: 310, y: 210 } })).toEqual([{ x: 310, y: 37.5 }]);
    const free = [{ x: 150, y: 100 }];
    expect(followBendpoints(free, d, { from: tgt, to: tgt })).toEqual(free);
  });

  it('applies to a view through moveNodesKeepingRoutes', () => {
    let p = createProject({ name: 'Routes', id: 'prj-r', now: '2026-12-06T00:00:00.000Z' });
    const viewId = p.views[0].id;
    p = addElement(p, { id: 'a', type: 'business-actor', name: 'A' }).project;
    p = addElement(p, { id: 'b', type: 'process', name: 'B', domainContext: 'business' }).project;
    p = addRelationship(p, { id: 'r1', type: 'assignment', source: 'a', target: 'b' }).project;
    p = addNodeToView(p, viewId, { id: 'na', conceptId: 'a', x: 0, y: 0, w: 120, h: 55 }).project;
    p = addNodeToView(p, viewId, { id: 'nb', conceptId: 'b', x: 240, y: 200, w: 120, h: 55 }).project;
    p = addConnectionToView(p, viewId, { id: 'c1', relationshipId: 'r1', sourceNodeId: 'na', targetNodeId: 'nb', bendpoints: [{ x: 300, y: 27.5 }] }).project;
    const moved = moveNodesKeepingRoutes(p, viewId, { na: { x: 0, y: 40 } });
    expect(moved.views[0].connections[0].bendpoints).toEqual([{ x: 300, y: 67.5 }]);
    expect(moved.views[0].nodes.find((n) => n.id === 'na')).toMatchObject({ x: 0, y: 40 });
  });
});
