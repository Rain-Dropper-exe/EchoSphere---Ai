// client/src/components/shell/SpaceTabsHeader.tsx
// Chrome-style top tab strip giving every Space first-class visual significance.
// Home is a pinned first tab, each Space renders as an elevated browser tab that merges
// cleanly into the workspace below, followed by a "+" New Space button and right-side actions.

import {
  Bell,
  Columns2,
  Compass,
  Home,
  LogOut,
  Moon,
  PanelLeft,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  APP_NAME,
  TERMS,
  type ServerSummary,
  type UserPublic,
  type UserStatusResponse,
} from '@echosphere/shared';
import { useThemeStore } from '../../stores/themeStore';
import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Kbd,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  cn,
} from '../../ui';

interface SpaceTabsHeaderProps {
  spaces: ServerSummary[];
  activeSpace: ServerSummary | null;
  isHomeRoute: boolean;
  isSidebarOpen: boolean;
  user: UserPublic | null;
  myStatus: UserStatusResponse | null;
  unreadNotifications: number;
  isPeopleOpen: boolean;
  isSplitActive: boolean;
  onToggleSidebar: () => void;
  onGoHome: () => void;
  onSelectSpace: (spaceId: string) => void;
  onOpenCreateSpace: () => void;
  onOpenJoinInvite: () => void;
  onOpenAddFriend: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onTogglePeople: () => void;
  onToggleSplit: () => void;
  onOpenStatus: () => void;
  onOpenUserSettings: () => void;
  onOpenSpaceSettings: () => void;
  onLogout: () => Promise<void>;
}

export default function SpaceTabsHeader({
  spaces,
  activeSpace,
  isHomeRoute,
  isSidebarOpen,
  user,
  myStatus,
  unreadNotifications,
  isPeopleOpen,
  isSplitActive,
  onToggleSidebar,
  onGoHome,
  onSelectSpace,
  onOpenCreateSpace,
  onOpenJoinInvite,
  onOpenAddFriend,
  onOpenSearch,
  onOpenNotifications,
  onTogglePeople,
  onToggleSplit,
  onOpenStatus,
  onOpenUserSettings,
  onOpenSpaceSettings,
  onLogout,
}: SpaceTabsHeaderProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const density = useThemeStore((s) => s.density);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  return (
    <header className="flex h-15 shrink-0 items-end justify-between gap-2 bg-backdrop px-2.5 pt-2 md:px-3.5">
      {/* Left: Brand Orb + Sidebar toggle + Chrome-Style Space Tabs */}
      <div className="flex min-w-0 flex-1 items-end gap-2 overflow-hidden">
        <div className="mb-2 flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onGoHome}
            title={`${APP_NAME} Home`}
            aria-label={`${APP_NAME} Home`}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-gradient-to-br from-accent to-accent-2 text-accent-ink shadow-soft transition hover:brightness-110"
          >
            <Sparkles className="h-4.5 w-4.5" />
          </button>

          <IconButton
            size="sm"
            label={isSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={onToggleSidebar}
            className="hidden md:inline-flex"
          >
            <PanelLeft className="h-4 w-4" />
          </IconButton>
        </div>

        {/* Scrollable Chrome-style BIG rounded-square icon tabs (hover shows full Space name) */}
        <TooltipProvider delayDuration={120}>
          <nav
            aria-label={TERMS.servers}
            className="flex min-w-0 items-end gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* Pinned Home Tab */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onGoHome}
                  aria-label="Home"
                  aria-current={isHomeRoute ? 'page' : undefined}
                  className={cn(
                    'group relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-t-[14px] transition duration-150',
                    isHomeRoute
                      ? 'border border-b-0 border-border bg-surface-1 text-text shadow-[0_-2px_10px_rgba(0,0,0,0.14)]'
                      : 'mb-1 h-11 w-11 rounded-[12px] text-text-muted hover:bg-surface-1/70 hover:text-text',
                  )}
                >
                  {isHomeRoute && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 top-0 h-[2.5px] rounded-full bg-accent-2"
                    />
                  )}
                  <Home className={cn('h-5 w-5 shrink-0', isHomeRoute ? 'text-accent-2' : 'opacity-85')} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom">Home — Friends &amp; DMs</TooltipContent>
            </Tooltip>

            {/* Each Space as a prominent rounded-square profile icon tab (pic or initials, tooltip on hover) */}
            {spaces.map((space) => {
              const isActive = !isHomeRoute && space.id === activeSpace?.id;
              return (
                <Tooltip key={space.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => onSelectSpace(space.id)}
                      aria-label={space.name}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'group relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-t-[14px] transition duration-150',
                        isActive
                          ? 'border border-b-0 border-border bg-surface-1 shadow-[0_-2px_10px_rgba(0,0,0,0.16)]'
                          : 'mb-1 h-11 w-11 rounded-[12px] border border-transparent hover:bg-surface-1/70',
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-3 top-0 h-[3px] rounded-full bg-accent"
                        />
                      )}
                      {space.iconUrl ? (
                        <img
                          src={space.iconUrl}
                          alt={space.name}
                          className={cn(
                            'h-9 w-9 rounded-[11px] object-cover transition',
                            isActive
                              ? 'ring-2 ring-accent/70'
                              : 'opacity-90 group-hover:opacity-100 group-hover:scale-[1.03]',
                          )}
                        />
                      ) : (
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] font-display text-xs font-bold transition',
                            isActive
                              ? 'bg-accent text-accent-ink shadow-soft'
                              : 'bg-surface-2 text-text group-hover:bg-accent-soft group-hover:text-accent',
                          )}
                        >
                          {space.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{space.name}</TooltipContent>
                </Tooltip>
              );
            })}

            {/* Chrome-style "+" New Tab button (Create Space / Join Invite) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Add or join ${TERMS.server.toLowerCase()}`}
                  title={`New ${TERMS.server} tab`}
                  className="mb-2 ml-1 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[11px] border border-dashed border-border text-text-muted transition hover:border-accent hover:bg-surface-1 hover:text-accent"
                >
                  <Plus className="h-4.5 w-4.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52 p-1.5">
                <DropdownMenuItem onSelect={onOpenCreateSpace} className="rounded-[10px]">
                  <Plus className="h-4 w-4 text-accent" />
                  Create {TERMS.server}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onOpenJoinInvite} className="rounded-[10px]">
                  <Compass className="h-4 w-4 text-accent-2" />
                  Join via Invite
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
        </TooltipProvider>
      </div>

      {/* Right: Search, Bold Teal Add Friend, Bell, Split, People, Theme, Account */}
      <div className="mb-1.5 flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="hidden h-8 cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-1 px-3 text-xs text-text-muted transition hover:border-accent/50 hover:text-text xl:flex"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Search…</span>
          <Kbd>Ctrl K</Kbd>
        </button>

        <IconButton size="sm" label="Search" onClick={onOpenSearch} className="xl:hidden">
          <Search className="h-4 w-4" />
        </IconButton>

        {/* Unmistakable solid Teal "+ Add Friend" button */}
        <button
          type="button"
          onClick={onOpenAddFriend}
          aria-label="Add Friend"
          data-testid="header-add-friend-btn"
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-accent-2 px-3 text-xs font-bold text-[#07211d] shadow-soft transition hover:brightness-110 active:scale-[0.98] [[data-theme=paper]_&]:text-white"
        >
          <UserPlus className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Add Friend</span>
        </button>

        <div className="relative">
          <IconButton size="sm" label="Notifications" onClick={onOpenNotifications}>
            <Bell className="h-4 w-4" />
          </IconButton>
          {unreadNotifications > 0 && (
            <span className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-ink">
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </span>
          )}
        </div>

        {activeSpace && !isHomeRoute && (
          <>
            <IconButton
              size="sm"
              label={isSplitActive ? 'Close split view' : 'Split view'}
              onClick={onToggleSplit}
              className={cn(
                'hidden md:inline-flex',
                isSplitActive && 'bg-accent-soft text-accent',
              )}
            >
              <Columns2 className="h-4 w-4" />
            </IconButton>
            <IconButton
              size="sm"
              label="Toggle people drawer"
              onClick={onTogglePeople}
              className={cn(isPeopleOpen && 'bg-accent-soft text-accent')}
            >
              <Users className="h-4 w-4" />
            </IconButton>
          </>
        )}

        <IconButton
          size="sm"
          label={`Switch to ${resolvedTheme === 'ink' ? 'Paper' : 'Ink'} theme`}
          onClick={toggleTheme}
          className="hidden sm:inline-flex"
        >
          {resolvedTheme === 'ink' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex cursor-pointer items-center rounded-full border border-border bg-surface-1 p-0.5 transition hover:border-accent/50"
            >
              <Avatar name={user?.username ?? '?'} size="sm" online />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 p-1.5">
            <DropdownMenuLabel className="flex flex-col gap-0.5">
              <span className="font-semibold text-text">{user?.username ?? 'Account'}</span>
              <span className="text-[11px] font-normal text-text-muted">
                {myStatus?.statusText || 'Online in EchoSphere'}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onOpenStatus} className="rounded-[10px]">
              <Sparkles className="h-4 w-4 text-accent" />
              Set custom status
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onOpenUserSettings} className="rounded-[10px]">
              <Settings className="h-4 w-4 text-text-muted" />
              Account &amp; Profile settings
            </DropdownMenuItem>
            {activeSpace && !isHomeRoute && (
              <DropdownMenuItem onSelect={onOpenSpaceSettings} className="rounded-[10px]">
                <Settings className="h-4 w-4 text-text-muted" />
                {TERMS.server} settings
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() => setDensity(density === 'cozy' ? 'compact' : 'cozy')}
              className="rounded-[10px]"
            >
              Density: {density === 'cozy' ? 'Cozy' : 'Compact'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={toggleTheme} className="rounded-[10px] sm:hidden">
              {resolvedTheme === 'ink' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              Switch to {resolvedTheme === 'ink' ? 'Paper' : 'Ink'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem danger onSelect={() => void onLogout()} className="rounded-[10px]">
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
