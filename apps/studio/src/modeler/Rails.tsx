import { BookOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, ShieldCheck, SlidersHorizontal, Waypoints, type LucideIcon } from 'lucide-react';
import { memo, useMemo } from 'react';
import { JUNCTION_TYPE, getEdition, type EditionId } from '@hexarch/archimate-core';
import { searchPalette } from '@hexarch/archimate-rules';
import { TypeIcon } from '@hexarch/archimate-renderer';
import { useNotationTheme } from '../lib/util.ts';
import { INSPECTOR_TABS, type InspectorTab } from './Inspector.tsx';
import { DND_TYPE } from './Palette.tsx';

const TAB_ICONS: Record<InspectorTab, LucideIcon> = {
  properties: SlidersHorizontal,
  relationships: Waypoints,
  validation: ShieldCheck,
  reference: BookOpen,
};

/**
 * Thin strip on the canvas's left edge. It shows or hides the construct palette; while the palette is
 * hidden it carries every construct as a small icon, one below the other and grouped by domain, like a
 * tool palette. Drag an icon onto the canvas, or click it to add the construct at the centre.
 */
export const PaletteRail = memo(function PaletteRail(props: { open: boolean; edition: EditionId; onToggle: () => void; onAddType: (typeId: string, junctionType?: 'and' | 'or') => void }) {
  const { open, edition } = props;
  const theme = useNotationTheme();
  const groups = useMemo(() => {
    const hits = searchPalette(edition, '');
    return getEdition(edition)
      .domains.map((d) => ({ id: d.id, name: d.name, items: hits.filter((h) => h.type.domain === d.id).map((h) => h.type) }))
      .filter((g) => g.items.length > 0);
  }, [edition]);
  return (
    <div className="side-rail side-rail--left">
      <button
        type="button"
        className="btn btn--icon btn--sm btn--ghost"
        onClick={props.onToggle}
        aria-label={open ? 'Hide palette' : 'Show palette'}
        aria-expanded={open}
        title={`${open ? 'Hide' : 'Show'} palette (P)`}
      >
        {open ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
      </button>
      {!open && (
        <div className="side-rail__tools" role="group" aria-label="Constructs">
          {groups.map((g) => (
            <div key={g.id} className="side-rail__group" role="group" aria-label={g.name}>
              {g.items.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn btn--icon btn--sm btn--ghost side-rail__tool"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_TYPE, t.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() => props.onAddType(t.id)}
                  aria-label={`Add ${t.name}`}
                  title={`${t.name}\n${t.meaning}`}
                >
                  <TypeIcon typeId={t.id} theme={theme} size={20} stroke="currentColor" />
                </button>
              ))}
            </div>
          ))}
          <div className="side-rail__group" role="group" aria-label="Connectors">
            {(['and', 'or'] as const).map((j) => (
              <button
                key={j}
                type="button"
                className="btn btn--icon btn--sm btn--ghost side-rail__tool"
                onClick={() => props.onAddType(JUNCTION_TYPE, j)}
                aria-label={`Add ${j === 'and' ? 'And' : 'Or'} junction`}
                title={`${j === 'and' ? 'And' : 'Or'} junction`}
              >
                <TypeIcon typeId={JUNCTION_TYPE} junctionType={j} theme={theme} size={20} stroke="currentColor" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Thin strip on the canvas's right edge: shows or hides the inspector, and picks its tab. Like an
 * activity bar, an icon opens the inspector on its tab; the active icon closes the inspector again.
 */
export function InspectorRail(props: { open: boolean; tab: InspectorTab; errors: number; onToggle: () => void; onTab: (t: InspectorTab) => void }) {
  const { open, tab, errors } = props;
  return (
    <div className="side-rail side-rail--right">
      <button
        type="button"
        className="btn btn--icon btn--sm btn--ghost"
        onClick={props.onToggle}
        aria-label={open ? 'Hide inspector' : 'Show inspector'}
        aria-expanded={open}
        aria-controls={open ? 'modeler-inspector' : undefined}
        title={`${open ? 'Hide' : 'Show'} inspector (I)`}
      >
        {open ? <PanelRightClose size={16} aria-hidden="true" /> : <PanelRightOpen size={16} aria-hidden="true" />}
      </button>
      <span className="side-rail__sep" aria-hidden="true" />
      <div className="side-rail__tabs" role="tablist" aria-label="Inspector tabs" aria-orientation="vertical">
        {INSPECTOR_TABS.map(({ id, label }) => {
          const Icon = TAB_ICONS[id];
          const active = open && tab === id;
          const count = id === 'validation' ? errors : 0;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              className="btn btn--icon btn--sm btn--ghost side-rail__tab"
              aria-selected={active}
              aria-controls={active ? 'modeler-inspector-panel' : undefined}
              aria-label={count ? `${label}, ${count} error${count === 1 ? '' : 's'}` : label}
              title={active ? `${label} — click again to hide the inspector` : label}
              onClick={() => props.onTab(id)}
            >
              <Icon size={16} aria-hidden="true" />
              {count > 0 && (
                <span className="side-rail__badge" aria-hidden="true">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
