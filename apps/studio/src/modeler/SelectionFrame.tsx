import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { NodeToolbar, Position, ViewportPortal, useReactFlow, useStore } from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  type LucideIcon,
} from 'lucide-react';
import type { Box } from './alignSnap.ts';
import type { AlignMode, DistributeAxis } from './arrangeSelection.ts';

const ALIGN: { mode: AlignMode; label: string; Icon: LucideIcon }[] = [
  { mode: 'left', label: 'Align left edges', Icon: AlignStartVertical },
  { mode: 'centre', label: 'Align centres (vertical line)', Icon: AlignCenterVertical },
  { mode: 'right', label: 'Align right edges', Icon: AlignEndVertical },
  { mode: 'top', label: 'Align top edges', Icon: AlignStartHorizontal },
  { mode: 'middle', label: 'Align middles (horizontal line)', Icon: AlignCenterHorizontal },
  { mode: 'bottom', label: 'Align bottom edges', Icon: AlignEndHorizontal },
];

/**
 * Gap between the selected elements and the frame, in flow units at `zoom`: clear of the connection
 * handles (they stand 14 units off each side) even with the 10px grip centred on the line.
 */
const framePad = (zoom: number) => 15 + 6 / zoom;

/**
 * Dashed frame around a multi-selection, with Align and Distribute above it. The frame's border is a
 * grip: dragging it moves the whole selection (as does dragging any selected element). Its inside lets
 * clicks through, so the elements in it stay clickable. Sizes are in screen pixels at every zoom.
 */
export function SelectionFrame(props: {
  box: Box;
  nodeIds: string[];
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onDragStart: () => void;
  onDragMove: (delta: { x: number; y: number }, free: boolean) => void;
  onDragEnd: () => void;
}) {
  const zoom = useStore((s) => s.transform[2]) || 1;
  const { screenToFlowPosition } = useReactFlow();
  const start = useRef<{ x: number; y: number } | null>(null);
  const pad = framePad(zoom);
  const { box } = props;
  const rect = { x: box.x - pad, y: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad };

  const onDown = (e: ReactPointerEvent<SVGRectElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    props.onDragStart();
  };
  const onMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (!start.current) return;
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    props.onDragMove({ x: p.x - start.current.x, y: p.y - start.current.y }, e.altKey);
  };
  const onUp = () => {
    if (!start.current) return;
    start.current = null;
    props.onDragEnd();
  };
  const few = props.nodeIds.length < 3;

  return (
    <>
      <ViewportPortal>
        <svg className="am-selection-frame" aria-hidden="true">
          <rect {...rect} className="am-selection-frame__line" />
          <rect
            {...rect}
            strokeWidth={10 / zoom}
            className="am-selection-frame__grip nodrag nopan"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
          >
            <title>Drag the frame to move the selection</title>
          </rect>
        </svg>
      </ViewportPortal>
      <NodeToolbar nodeId={props.nodeIds} isVisible position={Position.Top} offset={pad * zoom + 6} align="start">
        <div className="am-selection-tools" role="toolbar" aria-label={`Arrange ${props.nodeIds.length} selected elements`}>
          {ALIGN.map(({ mode, label, Icon }) => (
            <button key={mode} type="button" className="btn btn--sm btn--icon btn--ghost" onClick={() => props.onAlign(mode)} aria-label={label} title={label}>
              <Icon size={15} aria-hidden="true" />
            </button>
          ))}
          <span className="toolbar-sep" aria-hidden="true" />
          <button
            type="button"
            className="btn btn--sm btn--icon btn--ghost"
            disabled={few}
            onClick={() => props.onDistribute('horizontal')}
            aria-label="Distribute horizontally"
            title={few ? 'Distribute needs three or more elements' : 'Distribute horizontally: equal gaps'}
          >
            <AlignHorizontalDistributeCenter size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn--sm btn--icon btn--ghost"
            disabled={few}
            onClick={() => props.onDistribute('vertical')}
            aria-label="Distribute vertically"
            title={few ? 'Distribute needs three or more elements' : 'Distribute vertically: equal gaps'}
          >
            <AlignVerticalDistributeCenter size={15} aria-hidden="true" />
          </button>
        </div>
      </NodeToolbar>
    </>
  );
}
