// client/src/components/shell/MobileTabBar.tsx
// Bottom tab navigation visible below 768px (Home, Spaces, Search, You).

import { Compass, Home, Search, User } from 'lucide-react';
import { TERMS } from '@echosphere/shared';
import { cn } from '../../ui';

interface MobileTabBarProps {
  activeTab: 'home' | 'spaces' | 'search' | 'you';
  onSelectHome: () => void;
  onSelectSpaces: () => void;
  onSelectSearch: () => void;
  onSelectYou: () => void;
}

export default function MobileTabBar({
  activeTab,
  onSelectHome,
  onSelectSpaces,
  onSelectSearch,
  onSelectYou,
}: MobileTabBarProps) {
  const items = [
    { key: 'home' as const, label: 'Home', icon: Home, onClick: onSelectHome },
    { key: 'spaces' as const, label: TERMS.servers, icon: Compass, onClick: onSelectSpaces },
    { key: 'search' as const, label: 'Search', icon: Search, onClick: onSelectSearch },
    { key: 'you' as const, label: 'You', icon: User, onClick: onSelectYou },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="flex md:hidden h-14 shrink-0 items-center justify-around border-t border-border bg-surface-1 px-2"
    >
      {items.map(({ key, label, icon: Icon, onClick }) => (
        <button
          key={key}
          type="button"
          onClick={onClick}
          className={cn(
            'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition',
            activeTab === key ? 'text-accent' : 'text-text-muted',
          )}
        >
          <Icon className="h-5 w-5" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
