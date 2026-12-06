/**
 * Which view nodes and connections stay at full strength while something is selected: the selection,
 * the connections of its elements, the elements at their other ends, and the containers around all of
 * those. The rest of the view fades (on the canvas only; exports draw the model as it is).
 */

interface FocusNode {
  id: string;
  conceptId: string;
  parentId?: string;
}
interface FocusConnection {
  id: string;
  relationshipId: string;
  sourceNodeId: string;
  targetNodeId: string;
}

export interface SelectionFocus {
  nodeIds: Set<string>;
  connectionIds: Set<string>;
}

/**
 * Returns null when nothing in the view is selected, or when the focus would take in the whole view
 * (nothing would fade). A connection that ends on a junction carries the focus through it to the
 * junction's other connections, since the junction only joins them. Nesting stands for a relationship,
 * so the children of a selected element stay in focus as well.
 */
export function selectionFocus(
  view: { nodes: FocusNode[]; connections: FocusConnection[] },
  selected: ReadonlySet<string>,
  isJunctionNode: (nodeId: string) => boolean,
): SelectionFocus | null {
  const nodeIds = new Set<string>();
  const connectionIds = new Set<string>();
  const byNode = new Map<string, FocusConnection[]>();
  for (const c of view.connections) {
    for (const end of [c.sourceNodeId, c.targetNodeId]) {
      const list = byNode.get(end);
      if (list) list.push(c);
      else byNode.set(end, [c]);
    }
  }

  const reach: string[] = [];
  for (const n of view.nodes) {
    if (selected.has(n.conceptId)) {
      nodeIds.add(n.id);
      reach.push(n.id);
    }
  }
  for (const c of view.connections) {
    if (selected.has(c.relationshipId)) {
      connectionIds.add(c.id);
      nodeIds.add(c.sourceNodeId);
      nodeIds.add(c.targetNodeId);
      for (const end of [c.sourceNodeId, c.targetNodeId]) if (isJunctionNode(end)) reach.push(end);
    }
  }
  if (!nodeIds.size) return null;

  // Selected elements and junctions on the way pass the focus along their connections.
  const passed = new Set<string>();
  while (reach.length) {
    const id = reach.pop()!;
    if (passed.has(id)) continue;
    passed.add(id);
    for (const c of byNode.get(id) ?? []) {
      connectionIds.add(c.id);
      const other = c.sourceNodeId === id ? c.targetNodeId : c.sourceNodeId;
      nodeIds.add(other);
      if (isJunctionNode(other)) reach.push(other);
    }
  }

  const parentOf = new Map(view.nodes.map((n) => [n.id, n.parentId]));
  const conceptOf = new Map(view.nodes.map((n) => [n.id, n.conceptId]));
  for (const n of view.nodes) {
    if (n.parentId && selected.has(conceptOf.get(n.parentId) ?? '')) nodeIds.add(n.id);
  }
  for (const id of [...nodeIds]) {
    for (let p = parentOf.get(id); p && !nodeIds.has(p); p = parentOf.get(p)) nodeIds.add(p);
  }

  if (nodeIds.size === view.nodes.length && connectionIds.size === view.connections.length) return null;
  return { nodeIds, connectionIds };
}
