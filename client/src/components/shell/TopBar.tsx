// client/src/components/shell/TopBar.tsx
// Canvas header showing the active Room name, optional live badge, Search button,
// Notification bell (unread count), People drawer toggle, Split view toggle (desktop), and theme toggle.

import {
  Bell,
  Columns2,
  Hash,
  Moon,
  PanelLeft,
  Search,
  Sun,
  Users,
  Volume2,
} from 'lucide-react';
import { TERMS, type ChannelPublic } from '@echosphere/shared';
import { useThemeStore } from '../../stores/themeStore';
import { Badge, IconButton, Kbd, cn } from '../../ui';

interface TopBarProps {
  room: ChannelPublic | null;
  titleOverride?: string;
  isLive?: boolean;
  unreadNotifications: number;
  isTreeOpen: boolean;
  isSplitOpen: boolean;
  isPeopleOpen: boolean;
  onToggleTree: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onTogglePeople: () => void;
  onToggleSplit: () => void;
  onOpenCommandPalette: () => void;
}

export default function TopBar({
  room,
  titleOverride,
  isLive = true,
  unreadNotifications,
  isTreeOpen,
  isSplitOpen,
  isPeopleOpen,
  onToggleTree,
  onOpenSearch,
  onOpenNotifications,
  onTogglePeople,
  onToggleSplit,
  onOpenCommandPalette,
}: TopBarProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const isVoice = room?.type === 'VOICE';

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border bg-bg px-3 md:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <IconButton
          size="sm"
          label={isTreeOpen ? `Collapse ${TERMS.channels.toLowerCase()}` : `Expand ${TERMS.channels.toLowerCase()}`}
          onClick={onToggleTree}
          className="hidden md:inline-flex"
        >
          <PanelLeft className="h-4 w-4" />
        </IconButton>

        {room ? (
          <div className="flex min-w-0 items-center gap-2">
            {isVoice ? (
              <Volume2 className="h-4 w-4 shrink-0 text-text-muted" />
            ) : (
              <Hash className="h-4 w-4 shrink-0 text-text-muted" />
            )}
            <h1 className="truncate font-display text-[15px] font-semibold text-text">
              {room.name}
            </h1>
            {!isVoice && (
              <span
                className={cn(
                  'hidden sm:inline-flex h-2 w-2 rounded-full',
                  isLive ? 'bg-success' : 'bg-accent',
                )}
                title={isLive ? 'Connected' : 'Reconnecting'}
                aria-label={isLive ? 'Connected' : 'Reconnecting'}
              />
            )}
          </div>
        ) : (
          <h1 className="truncate font-display text-[15px] font-semibold text-text">
            {titleOverride ?? 'Home'}
          </h1>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden lg:inline-flex h-8 cursor-pointer items-center gap-2 rounded-[10px] border border-border bg-surface-1 px-2.5 text-xs text-text-muted transition hover:bg-surface-2 hover:text-text"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Jump to…</span>
          <Kbd>Ctrl K</Kbd>
        </button>

        <IconButton size="sm" label="Search messages" onClick={onOpenSearch}>
          <Search className="h-4 w-4" />
        </IconButton>

        <IconButton
          size="sm"
          label="Notifications"
          onClick={onOpenNotifications}
          className="relative"
        >
          <Bell className="h-4 w-4" />
          {unreadNotifications > 0 && (
            <Badge
              variant="danger"
              className="absolute -right-0.5 -top-0.5 h-4 min-w-[16px] justify-center px-1 py-0 text-[10px]"
            >
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </Badge>
          )}
        </IconButton>

        {room && (
          <>
            <IconButton
              size="sm"
              label={TERMS.members}
              active={isPeopleOpen}
              onClick={onTogglePeople}
            >
              <Users className="h-4 w-4" />
            </IconButton>

            <IconButton
              size="sm"
              label={isSplitOpen ? 'Close split view' : 'Open split view'}
              active={isSplitOpen}
              onClick={onToggleSplit}
              className="hidden md:inline-flex"
            >
              <Columns2 className="h-4 w-4" />
            </IconButton>
          </>
        )}

        <IconButton
          size="sm"
          label={`Switch to ${resolvedTheme === 'ink' ? 'Paper' : 'Ink'} theme`}
          onClick={toggleTheme}
          className="md:hidden"
        >
          {resolvedTheme === 'ink' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </IconButton>
      </div>
    </header>
  );
}
