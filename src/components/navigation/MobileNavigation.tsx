import { Crosshair, Home, Settings, Waypoints } from 'lucide-react';
import type { ComponentType } from 'react';
import type { PanelId } from '../../store/useSimulationStore';

type MobileNavigationProps = {
  activePanel: PanelId;
  onSelect: (panel: PanelId) => void;
};

type MobileNavigationItem = {
  label: string;
  panel: PanelId;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
};

const MOBILE_NAVIGATION_ITEMS: MobileNavigationItem[] = [
  { label: 'Home', panel: null, icon: Home },
  { label: 'Sessions', panel: 'sessions', icon: Waypoints },
  { label: 'Missions', panel: 'missions', icon: Crosshair },
  { label: 'Settings', panel: 'settings', icon: Settings },
];

export function MobileNavigation({ activePanel, onSelect }: MobileNavigationProps) {
  return (
    <nav className="mobile-navigation" data-testid="mobile-navigation" aria-label="Mobile Command Deck navigation">
      {MOBILE_NAVIGATION_ITEMS.map(({ label, panel, icon: Icon }) => {
        const active = activePanel === panel;
        return (
          <button
            key={label}
            type="button"
            className={active ? 'is-active' : undefined}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(panel)}
          >
            <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
