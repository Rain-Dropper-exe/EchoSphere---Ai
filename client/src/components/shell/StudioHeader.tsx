// client/src/components/shell/StudioHeader.tsx
// Top-Shelf Studio floating navigation deck replacing the vertical left icon rail and sidebar.
// Features EchoSphere's brand orb, a Space switcher card-dropdown, prominent Search pill,
// high-visibility Teal "+ Add Friend" button, Bell, People, Split view, Theme toggle, and Avatar menu.

import {
  Bell,
  ChevronDown,
  Columns2,
  Compass,
  Home,
  LogOut,
  Moon,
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
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Kbd,
  cn,
} from '../../ui';

interface StudioHeaderProps {
  spaces: ServerSummary[];
  activeSpace: ServerSummary | null;
  isHomeRoute: boolean;
  user: UserPublic | null;
  myStatus: UserStatusResponse | null;
  unreadNotifications: number;
  isPeopleOpen: boolean;
  isSplitActive: boolean;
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
  onOpenSpaceSettings: () => void;
  onLogout: () => Promise<void>;
}

export default function StudioHeader({
  spaces,
  activeSpace,
  isHomeRoute,
  user,
  myStatus,
  unreadNotifications,
  isPeopleOpen,
  isSplitActive,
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
  onOpenSpaceSettings,
  onLogout,
}: StudioHeaderProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const density = useThemeStore((s) => s.density);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 rounded-[18px] border border-border/80 bg-surface-1/90 px-2.5 shadow-card backdrop-blur-md md:gap-3 md:px-3.5">
      {/* Left: EchoSphere Brand Orb + Space Switcher */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onGoHome}
          title={`${APP_NAME} Home`}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-gradient-to-br from-accent to-accent-2 text-accent-ink shadow-pill transition hover:scale-[1.03] active:scale-[0.98]"
        >
          <Sparkles className="h-4.5 w-4.5" />
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 max-w-[190px] cursor-pointer items-center gap-2 rounded-full border border-border bg-bg px-3 py-1.5 text-left transition hover:border-accent/50 hover:bg-surface-2 sm:max-w-[240px]"
            >
              {isHomeRoute || !activeSpace ? (
                <>
                  <Home className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="truncate font-display text-sm font-semibold text-text">
                    Home Hub
                  </span>
                </>
              ) : (
                <>
                  <Compass className="h-3.5 w-3.5 shrink-0 text-accent-2" />
                  <span className="truncate font-display text-sm font-semibold text-text">
                    {activeSpace.name}
                  </span>
                </>
              )}
              <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-text-muted" />
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="start" className="w-64 p-1.5">
            <DropdownMenuLabel>Navigate</DropdownMenuLabel>
            <DropdownMenuItem onSelect={onGoHome} className="rounded-[10px]">
              <Home className="h-4 w-4 text-accent" />
              <span className="font-medium">Home Hub (Friends &amp; DMs)</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />
            <DropdownMenuLabel>Your {TERMS.servers}</DropdownMenuLabel>

            {spaces.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-text-muted">No spaces yet.</p>
            ) : (
              spaces.map((s) => {
                const selected = s.id === activeSpace?.id && !isHomeRoute;
                return (
                  <DropdownMenuItem
                    key={s.id}
                    onSelect={() => onSelectSpace(s.id)}
                    className={cn('rounded-[10px]', selected && 'bg-accent-soft text-accent')}
                  >
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-surface-2 font-display text-[11px] font-bold text-text">
                      {s.name.slice(0, 2).toUpperCase()}
                    </div>
                    <span className="truncate font-medium">{s.name}</span>
                    <Badge variant="default" className="ml-auto text-[10px]">
                      {s.role}
                    </Badge>
                  </DropdownMenuItem>
                );
              })
            )}

            <DropdownMenuSeparator />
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
      </div>

      {/* Center: Prominent Search Pill */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="hidden min-w-0 flex-1 max-w-md cursor-pointer items-center justify-between gap-3 rounded-full border border-border bg-bg/90 px-3.5 py-1.5 text-sm text-text-muted transition hover:border-accent/50 hover:text-text lg:flex"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="h-4 w-4 shrink-0" />
          <span className="truncate">Search {APP_NAME}…</span>
        </span>
        <Kbd>Ctrl K</Kbd>
      </button>

      {/* Right: Distinct, High-Visibility Actions */}
      <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
        {/* BIG, SOLID TEAL "+ Add Friend" button — unmistakably separated */}
        <button
          type="button"
          onClick={onOpenAddFriend}
          aria-label="Add Friend"
          data-testid="header-add-friend-btn"
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent-2 px-3 text-xs font-bold text-[#07211d] shadow-pill transition hover:brightness-110 active:scale-[0.98] sm:px-4 sm:text-[13px] [[data-theme=paper]_&]:text-white"
        >
          <UserPlus className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Add Friend</span>
        </button>

        {/* Mobile/tablet search icon */}
        <IconButton size="sm" label="Search" onClick={onOpenSearch} className="lg:hidden">
          <Search className="h-4 w-4" />
        </IconButton>

        {/* Notification Bell */}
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

        {/* Space-only quick toggles */}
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

        {/* Theme toggle */}
        <IconButton
          size="sm"
          label={`Switch to ${resolvedTheme === 'ink' ? 'Paper' : 'Ink'} theme`}
          onClick={toggleTheme}
          className="hidden sm:inline-flex"
        >
          {resolvedTheme === 'ink' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconButton>

        {/* Profile / Account Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-bg p-0.5 pr-2 transition hover:border-accent/50"
            >
              <Avatar name={user?.username ?? '?'} size="sm" online />
              <span className="hidden max-w-[90px] truncate text-xs font-semibold text-text xl:inline">
                {user?.username ?? 'You'}
              </span>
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
