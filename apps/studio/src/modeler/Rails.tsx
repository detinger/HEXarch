import { BookOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, ShieldCheck, SlidersHorizontal, Waypoints, type LucideIcon } from 'lucide-react';
import { INSPECTOR_TABS, type InspectorTab } from './Inspector.tsx';

const TAB_ICONS: Record<InspectorTab, LucideIcon> = {
  properties: SlidersHorizontal,
  relationships: Waypoints,
  validation: ShieldCheck,
  reference: BookOpen,
};

/** Thin strip on the canvas's left edge: shows or hides the construct palette. */
export function PaletteRail({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="side-rail side-rail--left">
      <button
        type="button"
        className="btn btn--icon btn--sm btn--ghost"
        onClick={onToggle}
        aria-label={open ? 'Hide palette' : 'Show palette'}
        aria-expanded={open}
        title={`${open ? 'Hide' : 'Show'} palette (P)`}
      >
        {open ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}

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
