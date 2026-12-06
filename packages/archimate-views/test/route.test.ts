import { describe, expect, it } from 'vitest';
import type { Point, View } from '@hexarch/archimate-core';
import { ROUTE_CLEARANCE, ROUTE_MAX_NODES, blockedConnections, lineClashes, routeConnections, routeViewConnections, segmentCrossesBox, separateLines, type RouteBox, type RouteConnection } from '../src/index.ts';
import { mini, shuffled } from './fixture.ts';

const box = (x: number, y: number, w = 120, h = 56): RouteBox => ({ x, y, w, h });
const centre = (b: RouteBox) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const conn = (id: string, source: string, target: string, bendpoints: Point[] = []): RouteConnection => ({ id, source, target, bendpoints });

/** A row of three boxes: a connection from a to c runs through b. */
const row = { a: box(0, 0), b: box(200, 0), c: box(400, 0) };

function line(boxes: Record<string, RouteBox>, c: RouteConnection, bends: Point[]) {
  return [centre(boxes[c.source]), ...bends, centre(boxes[c.target])];
}

function expectClear(points: Point[], obstacles: RouteBox[], clearance: number) {
  for (let i = 1; i < points.length; i++) for (const o of obstacles) expect(segmentCrossesBox(points[i - 1], points[i], { x: o.x - clearance, y: o.y - clearance, w: o.w + 2 * clearance, h: o.h + 2 * clearance }), JSON.stringify([points[i - 1], points[i], o])).toBe(false);
}

function expectRightAngles(points: Point[]) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    expect(Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1, JSON.stringify([a, b])).toBe(true);
  }
}

describe('routeConnections', () => {
  it('leaves connections that run through no element alone', () => {
    const boxes = { a: box(0, 0), b: box(200, 0), c: box(200, 200) };
    const input = { boxes, connections: [conn('ab', 'a', 'b'), conn('ac', 'a', 'c'), conn('bc', 'b', 'c', [{ x: 400, y: 100 }])] };
    expect(routeConnections(input, 'blocked')).toEqual({});
    // reset: straight lines, so only the connection with bendpoints changes.
    expect(routeConnections(input, 'reset')).toEqual({ bc: [] });
  });

  it('routes a connection around the element in its way, at right angles and with clearance', () => {
    const c = conn('ac', 'a', 'c');
    const out = routeConnections({ boxes: row, connections: [c] }, 'blocked');
    expect(out.ac.length).toBeGreaterThanOrEqual(2);
    const points = line(row, c, out.ac);
    expectRightAngles(points);
    expectClear(points.slice(1, -1).length ? points : points, [row.b], ROUTE_CLEARANCE - 1);
    for (const p of out.ac) expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
  });

  it('blocked mode keeps routes that are clear; reset mode reroutes from straight lines', () => {
    const detour = [
      { x: 60, y: -40 },
      { x: 460, y: -40 },
    ];
    const keep = routeConnections({ boxes: row, connections: [conn('ac', 'a', 'c', detour)] }, 'blocked');
    expect(keep).toEqual({});
    const reset = routeConnections({ boxes: row, connections: [conn('ac', 'a', 'c', detour)] }, 'reset');
    expect(reset.ac).toBeDefined();
    expectClear(line(row, conn('ac', 'a', 'c'), reset.ac), [row.b], ROUTE_CLEARANCE - 1);
  });

  it('groupings and boxes around an end never block', () => {
    const boxes = { ...row, group: box(-40, -40, 600, 140), outer: box(380, -20, 160, 96) };
    const out = routeConnections({ boxes, passThrough: new Set(['group']), connections: [conn('ab', 'a', 'b'), conn('ac', 'a', 'c')] }, 'blocked');
    expect(Object.keys(out)).toEqual(['ac']);
    expectClear(line(boxes, conn('ac', 'a', 'c'), out.ac), [row.b], ROUTE_CLEARANCE - 1);
  });

  it('spreads parallel routes instead of drawing one over the other', () => {
    const out = routeConnections({ boxes: row, connections: [conn('ac', 'a', 'c'), conn('ca', 'c', 'a')] }, 'reset');
    const horizontal = (bends: Point[]) => bends.slice(0, -1).flatMap((p, i) => (p.y === bends[i + 1].y ? [p.y] : []));
    expect(horizontal(out.ac)).not.toEqual(horizontal(out.ca));
  });

  it('a connection that cannot be routed keeps its line (blocked) or becomes straight (reset)', () => {
    // c is walled in on every side.
    const boxes = { a: box(0, 200), c: box(400, 200), n: box(360, 140, 200, 50), s: box(360, 266, 200, 50), w: box(340, 140, 50, 176), e: box(530, 140, 50, 176) };
    const old = [{ x: 200, y: 400 }];
    expect(routeConnections({ boxes, connections: [conn('ac', 'a', 'c', old)] }, 'blocked')).toEqual({});
    expect(routeConnections({ boxes, connections: [conn('ac', 'a', 'c', old)] }, 'reset')).toEqual({ ac: [] });
  });

  it('is deterministic: the same routes whatever the order of boxes and connections', () => {
    const boxes: Record<string, RouteBox> = {};
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) boxes[`n${r}${c}`] = box(c * 160, r * 120);
    const connections = [conn('x1', 'n00', 'n04'), conn('x2', 'n10', 'n33'), conn('x3', 'n21', 'n01'), conn('x4', 'n30', 'n34'), conn('x5', 'n02', 'n32')];
    const a = routeConnections({ boxes, connections }, 'reset');
    expect(Object.keys(a).length).toBeGreaterThan(0);
    const keys = shuffled(Object.keys(boxes), 3);
    const reordered = Object.fromEntries(keys.map((k) => [k, boxes[k]]));
    expect(routeConnections({ boxes: reordered, connections: shuffled(connections, 4) }, 'reset')).toEqual(a);
    const all = Object.values(boxes);
    for (const c of connections) {
      const others = all.filter((b) => b !== boxes[c.source] && b !== boxes[c.target]);
      expectClear(line(boxes, c, a[c.id] ?? []), others, 0);
    }
  });
});

describe('blockedConnections and limits', () => {
  it('lists the connections whose drawn line runs through another element', () => {
    const input = { boxes: row, connections: [conn('ab', 'a', 'b'), conn('ac', 'a', 'c'), conn('ac2', 'a', 'c', [{ x: 60, y: -40 }, { x: 460, y: -40 }])] };
    expect(blockedConnections(input)).toEqual(['ac']);
    const routed = routeConnections(input, 'blocked');
    expect(blockedConnections({ ...input, connections: input.connections.map((c) => ({ ...c, bendpoints: routed[c.id] ?? c.bendpoints })) })).toEqual([]);
  });

  it('does not route views above ROUTE_MAX_NODES; reset still drops old bendpoints', () => {
    const boxes: Record<string, RouteBox> = { ...row };
    for (let i = 0; i < ROUTE_MAX_NODES; i++) boxes[`x${i}`] = box(1000 + (i % 40) * 160, Math.floor(i / 40) * 100);
    const connections = [conn('ac', 'a', 'c'), conn('ab', 'a', 'b', [{ x: 100, y: 200 }])];
    expect(routeConnections({ boxes, connections }, 'blocked')).toEqual({});
    expect(routeConnections({ boxes, connections }, 'reset')).toEqual({ ab: [] });
  });
});

describe('routeViewConnections', () => {
  it('uses the view nodes and lets groupings through', () => {
    const p = mini(['a', 'b', 'c', ['g', 'grouping', 'Group']], [['r1', 'association', 'a', 'c']]);
    const node = (id: string, b: RouteBox) => ({ id: `n-${id}`, conceptId: id, ...b, variant: 'box' as const, locked: false });
    const view: View = {
      id: 'v',
      name: 'V',
      kind: 'manual',
      documentation: '',
      nodes: [node('g', box(-40, -40, 600, 140)), node('a', row.a), node('b', row.b), node('c', row.c)],
      connections: [{ id: 'c1', relationshipId: 'r1', sourceNodeId: 'n-a', targetNodeId: 'n-c', bendpoints: [] }],
    };
    const out = routeViewConnections(p, view, 'blocked');
    expect(Object.keys(out)).toEqual(['c1']);
  });
});

describe('lineClashes and separateLines', () => {
  const pick = (k: ReturnType<typeof lineClashes>) => k.map(({ a, b, kind }) => `${a}|${b}|${kind}`);

  it('finds lines that run on top of each other, and pulls them apart', () => {
    for (const gap of [180, 40]) {
      const boxes = { a: box(0, 0), b: box(120 + gap, 0) };
      const connections = [conn('c1', 'a', 'b'), conn('c2', 'b', 'a')];
      expect(pick(lineClashes({ boxes, connections }))).toEqual(['c1|c2|overlap']);
      const { routes, before, after } = separateLines({ boxes, connections });
      expect({ before, after, ids: Object.keys(routes) }).toEqual({ before: 1, after: 0, ids: ['c2'] });
      expectRightAngles(line(boxes, connections[1], routes.c2));
    }
  });

  it('lets the lines of one bus run together', () => {
    const boxes = { a: box(0, 0), b: box(0, 200), j: { x: 400, y: 120, w: 15, h: 15 } };
    const connections = [conn('c1', 'a', 'j', [{ x: 200, y: 28 }, { x: 200, y: 127.5 }]), conn('c2', 'b', 'j', [{ x: 200, y: 228 }, { x: 200, y: 127.5 }])];
    expect(lineClashes({ boxes, connections, junctions: new Set(['j']) })).toEqual([]);
    expect(pick(lineClashes({ boxes, connections }))).toEqual(['c1|c2|overlap']);
  });

  it('finds a bend sitting on another line, but not a line that only crosses it', () => {
    const boxes = { a: box(0, 0), b: box(400, 0), c: box(150, 200), d: box(450, -200), e: box(150, -200) };
    const ab = conn('ab', 'a', 'b');
    expect(lineClashes({ boxes, connections: [ab, conn('cd', 'c', 'd', [{ x: 210, y: 28 }])] })).toEqual([{ a: 'ab', b: 'cd', kind: 'touch', at: { x: 210, y: 28 } }]);
    expect(lineClashes({ boxes, connections: [ab, conn('ce', 'c', 'e', [{ x: 210, y: 28 }])] })).toEqual([]);
    expect(lineClashes({ boxes, connections: [ab, conn('ce', 'c', 'e')] })).toEqual([]);
  });

  it('reroutes as few connections as it can and keeps the rest', () => {
    const boxes = { a: box(0, 0), b: box(300, 0) };
    const connections = [conn('c1', 'a', 'b'), conn('c2', 'b', 'a'), conn('c3', 'a', 'b')];
    expect(pick(lineClashes({ boxes, connections }))).toEqual(['c1|c2|overlap', 'c1|c3|overlap', 'c2|c3|overlap']);
    const { routes, after } = separateLines({ boxes, connections });
    expect(Object.keys(routes).sort()).toEqual(['c2', 'c3']);
    expect(after).toBe(0);
  });
});
