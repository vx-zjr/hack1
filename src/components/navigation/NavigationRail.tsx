import { Crosshair, Home, Settings, Waypoints } from 'lucide-react';
import type { ComponentType } from 'react';
import type { PanelId } from '../../store/useSimulationStore';

type NavigationRailProps = {
  activePanel: PanelId;
  onSelect: (panel: PanelId) => void;
};

type RailItem = {
  label: string;
  panel: PanelId;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
};

const RAIL_ITEMS: RailItem[] = [
  { label: 'Home', panel: null, icon: Home },
  { label: 'Sessions', panel: 'sessions', icon: Waypoints },
  { label: 'Missions', panel: 'missions', icon: Crosshair },
  { label: 'Settings', panel: 'settings', icon: Settings },
];

export function NavigationRail({ activePanel, onSelect }: NavigationRailProps) {
  return (
    <nav className="navigation-rail" data-testid="desktop-navigation" aria-label="Command Deck navigation">
      <div className="navigation-rail__mark" aria-label="SEK OS">S//</div>
      <div className="navigation-rail__items">
        {RAIL_ITEMS.map(({ label, panel, icon: Icon }) => {
          const active = activePanel === panel;
          return (
            <button
              key={label}
              type="button"
              className={`navigation-rail__item${active ? ' is-active' : ''}`}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelect(panel)}
            >
              <Icon size={18} strokeWidth={1.6} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
      <div className="navigation-rail__status" title="Local simulation online">
        <span />
        <b>LOC</b>
      </div>
    </nav>
  );
}
