import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Handle, NodeResizer, NodeToolbar, Position, useInternalNode, useReactFlow, useStore, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import { CircleHelp, Link, Plus } from 'lucide-react';
import { JUNCTION_TYPE, followBendpoints, typeLabel, type DomainId, type RelationshipType } from '@hexarch/archimate-core';
import { allowedRelationships } from '@hexarch/archimate-rules';
import { ElementSymbol, elementSilhouette, relationshipPrimitive, routeConnection, toReact, type Pt } from '@hexarch/archimate-renderer';
import { useStudio } from '../state/store.ts';
import { useNotationTheme } from '../lib/util.ts';
import { BEND_SNAP_PX, snapBendpoint } from './bendSnap.ts';

export type ArchimateNodeData = {
  conceptId: string;
  typeId: string;
  label: string;
  variant: 'box' | 'icon';
  domainContext?: DomainId;
  junctionType?: 'and' | 'or';
  occurrences: number;
  single: boolean;
  locked: boolean;
  /** This node contains nested children in the current view; draw it as a container. */
  isContainer: boolean;
  /** The context pad is open on this node (right-click, or Shift+F10 on the selected node). */
  padOpen: boolean;
  onPad?: (action: 'add' | 'connect' | 'explain', occurrenceId: string) => void;
  onResized?: (occurrenceId: string, box: { x: number; y: number; w: number; h: number }) => void;
  onRename?: (conceptId: string, name: string) => void;
};
export type ArchimateNode = Node<ArchimateNodeData, 'archimate'>;

export type ArchimateEdgeData = {
  relationshipId: string;
  typeId: RelationshipType;
  label: string;
  accessMode?: 'access' | 'read' | 'write' | 'readwrite';
  directed?: boolean;
  influenceStrength?: string;
  sourceMultiplicity?: string;
  targetMultiplicity?: string;
  bendpoints: Pt[];
  /** Stored boxes of the end elements: while one is dragged, straight segments into it follow it live. */
  sourceBox?: { x: number; y: number; w: number; h: number };
  targetBox?: { x: number; y: number; w: number; h: number };
  markerPrefix: string;
  /** Index of this connection's selected bendpoint, if any: Delete removes it. */
  selectedBend: number | null;
  onBendpoints?: (connectionId: string, points: Pt[]) => void;
  onBendSelect?: (connectionId: string, index: number) => void;
};
export type ArchimateEdge = Edge<ArchimateEdgeData, 'archimate'>;

/**
 * React Flow node backed by the shared primitive registry. Selection, compatibility cues
 * and the context pad sit outside the normative symbol (STYLE.md 8).
 */
export const ArchimateNodeView = memo(function ArchimateNodeView({ id, data, selected, width, height }: NodeProps<ArchimateNode>) {
  const theme = useNotationTheme();
  const edition = useStudio((s) => s.history?.present.edition ?? 'archimate-4');
  const connectingFrom = useStudio((s) => s.connectingFromType);
  const w = width ?? 120;
  const h = height ?? 55;
  let cue: 'compatible' | 'incompatible' | null = null;
  if (connectingFrom) {
    const rels = allowedRelationships(edition, connectingFrom, data.typeId).filter((r) => r !== 'association');
    cue = rels.length > 0 ? 'compatible' : 'incompatible';
  }
  const isJunction = data.typeId === JUNCTION_TYPE;
  const label = `${data.label || 'Unnamed'}, ${isJunction ? `${data.junctionType ?? 'and'} junction` : typeLabel(edition, data.typeId)}`;

  // Double-click the element to rename it inline (STYLE.md 8); junctions and missing elements have no name.
  const canRename = !!data.onRename && !data.locked && !isJunction && data.typeId !== 'missing';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);
  const startEdit = () => {
    if (!canRename) return;
    setDraft(data.label);
    setEditing(true);
  };
  const commitEdit = () => {
    setEditing(false);
    const name = draft.trim();
    if (name && name !== data.label) data.onRename?.(data.conceptId, name);
  };

  return (
    <div
      className={`am-rf-node${selected ? ' is-selected' : ''}${cue ? ` am-cue-${cue}` : ''}${data.isContainer ? ' am-rf-node--container' : ''}`}
      style={{ width: w, height: h }}
      aria-label={label}
      title={label}
      onDoubleClick={(e) => {
        if (!canRename) return;
        e.stopPropagation();
        startEdit();
      }}
    >
      {editing && (
        <input
          ref={inputRef}
          autoFocus
          className="am-rename-input nodrag nopan"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              commitEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
            }
          }}
        />
      )}
      <NodeResizer isVisible={selected && data.single && !data.locked} minWidth={isJunction ? 10 : 40} minHeight={isJunction ? 10 : 28} keepAspectRatio={isJunction}
        onResizeEnd={(_, p) => data.onResized?.(id, { x: p.x, y: p.y, w: p.width, h: p.height })} lineClassName="am-resize-line" handleClassName="am-resize-handle" />
      <ElementSymbol typeId={data.typeId} label={data.label} w={w} h={h} theme={theme} variant={data.variant} domainContext={data.domainContext} junctionType={data.junctionType} nested={data.isContainer} />
      {selected && !editing && (() => {
        const sil = elementSilhouette(data.typeId, w, h, { variant: data.variant, pad: 0 });
        // Same viewBox as ElementSymbol so the outline maps 1:1 onto the drawn shape.
        return (
          <svg className="am-selection-outline" width={w} height={h} viewBox={`-1 -1 ${w + 2} ${h + 2}`} overflow="visible" aria-hidden="true" focusable="false">
            {'circle' in sil ? <circle cx={sil.circle.cx} cy={sil.circle.cy} r={sil.circle.r} /> : <path d={sil.path} />}
          </svg>
        );
      })()}
      {data.occurrences > 1 && (
        <span className="am-occ-badge" title={`This element appears ${data.occurrences} times in this view`}>
          ×{data.occurrences}
        </span>
      )}
      {cue && (
        <span className={`am-cue am-cue--${cue}`} aria-hidden="true">
          {cue === 'compatible' ? 'Compatible' : 'Incompatible'}
        </span>
      )}
      {/* Source handles on all four sides — connections are floating, so the side chosen only sets the drag start. */}
      <Handle id="src-right" type="source" position={Position.Right} className="am-handle am-handle--right" title="Drag to connect" />
      <Handle id="src-left" type="source" position={Position.Left} className="am-handle am-handle--left" title="Drag to connect" />
      <Handle id="src-top" type="source" position={Position.Top} className="am-handle am-handle--top" title="Drag to connect" />
      <Handle id="src-bottom" type="source" position={Position.Bottom} className="am-handle am-handle--bottom" title="Drag to connect" />
      {/* Edges are floating (clipped at the node box); React Flow still needs a target handle to mount them. */}
      <Handle type="target" position={Position.Left} className="am-handle-target" isConnectable={false} aria-hidden="true" />
      {/* Context pad: right-click only, icons only, diagonally off the top-right corner. Junctions get none
          (no Add suggestions, no reference entry), so nothing is drawn for them. */}
      {data.onPad && !isJunction && (
        <NodeToolbar isVisible={data.padOpen} position={Position.Right} align="start" offset={6}>
          <div className="am-context-pad" role="toolbar" aria-label={`Actions for ${data.label || 'element'}`}>
            <button type="button" className="btn btn--sm btn--icon btn--ghost" onClick={() => data.onPad?.('add', id)} title="Add a related element" aria-label="Add a related element">
              <Plus size={15} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn--sm btn--icon btn--ghost" onClick={() => data.onPad?.('connect', id)} title="Connect to an element in this view" aria-label="Connect to an element in this view">
              <Link size={15} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn--sm btn--icon btn--ghost" onClick={() => data.onPad?.('explain', id)} title="Explain this construct" aria-label="Explain this construct">
              <CircleHelp size={15} aria-hidden="true" />
            </button>
          </div>
        </NodeToolbar>
      )}
    </div>
  );
});

function nodeBox(n: ReturnType<typeof useInternalNode>) {
  if (!n) return null;
  return { x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w: n.measured.width ?? n.width ?? 120, h: n.measured.height ?? n.height ?? 55 };
}

export const ArchimateEdgeView = memo(function ArchimateEdgeView({ id, source, target, data, selected }: EdgeProps<ArchimateEdge>) {
  const theme = useNotationTheme();
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  const { screenToFlowPosition, getZoom } = useReactFlow();
  const [live, setLive] = useState<Pt[] | null>(null);
  /** Alignment guides shown while a dragged bendpoint is snapped. */
  const [guides, setGuides] = useState<[Pt, Pt][]>([]);
  const dragIndex = useRef<number | null>(null);
  const moved = useRef(false);
  const sb = nodeBox(s);
  const tb = nodeBox(t);
  if (!sb || !tb || !data) return null;
  // While an end element is being moved (same size, new place), segments that ran straight into it
  // follow it, exactly as the committed move will store them (followBendpoints).
  const centre = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const endMove = (stored: typeof sb | undefined, now: typeof sb) => {
    const from = centre(stored ?? now);
    return { from, to: stored && stored.w === now.w && stored.h === now.h ? centre(now) : from };
  };
  const bends = live ?? followBendpoints(data.bendpoints, endMove(data.sourceBox, sb), endMove(data.targetBox, tb));
  const points = routeConnection(sb, tb, bends, {
    source: s?.type === 'archimate' && (s.data as ArchimateNodeData).typeId === JUNCTION_TYPE ? 'circle' : 'rect',
    target: t?.type === 'archimate' && (t.data as ArchimateNodeData).typeId === JUNCTION_TYPE ? 'circle' : 'rect',
  });
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
  const prim = relationshipPrimitive({
    typeId: data.typeId,
    points,
    theme,
    markerPrefix: data.markerPrefix,
    label: data.label,
    accessMode: data.accessMode,
    directed: data.directed,
    influenceStrength: data.influenceStrength,
    sourceMultiplicity: data.sourceMultiplicity,
    targetMultiplicity: data.targetMultiplicity,
  });

  // Pressing a bendpoint selects it (Delete then removes it) and starts a drag; only a real move commits.
  const onDown = (i: number) => (e: ReactPointerEvent<SVGGElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragIndex.current = i;
    moved.current = false;
    data.onBendSelect?.(id, i);
    setLive([...data.bendpoints]);
  };
  const onMove = (e: ReactPointerEvent<SVGGElement>) => {
    if (dragIndex.current === null || !live) return;
    const i = dragIndex.current;
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    // Snap into line with the neighbouring points (the element centre at either end), so the segment
    // runs exactly horizontal or vertical and leaves the element at the middle of its side.
    // ⌥/Alt places the bendpoint freely.
    const centre = (b: { x: number; y: number; w: number; h: number }) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
    const neighbours = [i === 0 ? centre(sb) : live[i - 1], i === live.length - 1 ? centre(tb) : live[i + 1]];
    const snapped = e.altKey ? null : snapBendpoint(p, neighbours, BEND_SNAP_PX / (getZoom() || 1));
    const next = [...live];
    next[i] = snapped?.point ?? { x: Math.round(p.x), y: Math.round(p.y) };
    moved.current = true;
    setLive(next);
    setGuides(snapped?.guides ?? []);
  };
  const onUp = () => {
    if (dragIndex.current !== null && live && moved.current) data.onBendpoints?.(id, live);
    dragIndex.current = null;
    setLive(null);
    setGuides([]);
  };

  return (
    <g className={`am-rf-edge${selected ? ' is-selected' : ''}`} data-relationship={data.relationshipId}>
      <title>Double-click to label · right-click to add or remove bendpoints</title>
      <path d={d} fill="none" stroke="transparent" strokeWidth={14} className="react-flow__edge-interaction" />
      {selected && <path d={d} fill="none" stroke="var(--canvas-selection)" strokeOpacity={0.3} strokeWidth={6} />}
      {toReact(prim)}
      {guides.map(([a, b], i) => (
        <line key={`g${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="am-bend-guide" />
      ))}
      {selected && (
        <BendHandles
          bends={bends}
          selectedIndex={data.selectedBend}
          onDown={onDown}
          onMove={onMove}
          onUp={onUp}
          onRemove={(i) => data.onBendpoints?.(id, data.bendpoints.filter((_, j) => j !== i))}
        />
      )}
    </g>
  );
});

/**
 * Bendpoint handles of the selected connection. They keep one screen size at every zoom (5px dot in a
 * 20px grab area) and answer over their whole area, so a zoomed-out view still lets them be grabbed.
 * Only the selected connection mounts this, so zooming re-renders no other edge.
 */
function BendHandles(props: {
  bends: Pt[];
  selectedIndex: number | null;
  onDown: (i: number) => (e: ReactPointerEvent<SVGGElement>) => void;
  onMove: (e: ReactPointerEvent<SVGGElement>) => void;
  onUp: () => void;
  onRemove: (i: number) => void;
}) {
  const zoom = useStore((s) => s.transform[2]);
  const k = 1 / (zoom || 1);
  return (
    <>
      {props.bends.map((p, i) => (
        <g
          key={i}
          className={`am-bendpoint-handle nodrag nopan${props.selectedIndex === i ? ' is-selected' : ''}`}
          data-bend-index={i}
          onPointerDown={props.onDown(i)}
          onPointerMove={props.onMove}
          onPointerUp={props.onUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            props.onRemove(i);
          }}
        >
          <title>Drag to move · click, then Delete to remove · right-click for options</title>
          <circle cx={p.x} cy={p.y} r={10 * k} className="am-bendpoint-hit" />
          <circle cx={p.x} cy={p.y} r={5 * k} className="am-bendpoint" />
        </g>
      ))}
    </>
  );
}

export const nodeTypes = { archimate: ArchimateNodeView };
export const edgeTypes = { archimate: ArchimateEdgeView };
