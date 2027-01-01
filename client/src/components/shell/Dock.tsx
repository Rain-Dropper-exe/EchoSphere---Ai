// client/src/components/shell/Dock.tsx
// 64px leftmost Dock holding Home, Space rounded-square tiles (with tooltips & active indicator),
// Add/Join actions, and quick links to System Status and the dev UI gallery.

import { Compass, Home, Moon, Palette, Plus, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_NAME, TERMS, type ServerSummary } from '@echosphere/shared';
import { useThemeStore } from '../../stores/themeStore';
import { Tooltip, TooltipContent, TooltipTrigger, cn } from '../../ui';

interface DockProps {
  spaces: ServerSummary[];
  activeSpaceId: string | null;
  isHomeActive: boolean;
  onSelectHome: () => void;
  onSelectSpace: (spaceId: string) => void;
  onOpenCreateSpace: () => void;
}

function spaceInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const second = parts[1];
  if (first && second) {
    return `${first[0] ?? ''}${second[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function Dock({
  spaces,
  activeSpaceId,
  isHomeActive,
  onSelectHome,
  onSelectSpace,
  onOpenCreateSpace,
}: DockProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  return (
    <nav
      aria-label={TERMS.servers}
      className="hidden md:flex w-[64px] shrink-0 flex-col items-center gap-2 border-r border-border bg-bg py-3 overflow-y-auto"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onSelectHome}
            aria-label={`${APP_NAME} Home`}
            aria-current={isHomeActive ? 'page' : undefined}
            className={cn(
              'relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] transition duration-150 ease-out',
              isHomeActive
                ? 'bg-accent text-accent-ink shadow-soft'
                : 'bg-surface-1 text-text-muted hover:bg-surface-2 hover:text-text',
            )}
          >
            <Home className="h-5 w-5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Home</TooltipContent>
      </Tooltip>

      <div className="my-1 h-px w-8 bg-border" />

      <div className="flex flex-col items-center gap-2">
        {spaces.map((space) => {
          const active = space.id === activeSpaceId && !isHomeActive;
          return (
            <Tooltip key={space.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onSelectSpace(space.id)}
                  aria-label={space.name}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] font-display text-sm font-semibold transition duration-150 ease-out',
                    active
                      ? 'bg-accent text-accent-ink shadow-soft'
                      : 'bg-surface-1 text-text hover:bg-surface-2',
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-2.5 h-6 w-1 rounded-r-full bg-accent"
                    />
                  )}
                  {spaceInitials(space.name)}
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{space.name}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>

      <div className="my-1 h-px w-8 bg-border" />

      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onOpenCreateSpace}
            aria-label={`Create a ${TERMS.server.toLowerCase()}`}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] bg-surface-1 text-accent-2 transition duration-150 ease-out hover:bg-accent-2-soft"
          >
            <Plus className="h-5 w-5" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">Create {TERMS.server}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            to="/invite"
            aria-label={`Join a ${TERMS.server.toLowerCase()}`}
            className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-surface-1 text-text-muted transition duration-150 ease-out hover:bg-surface-2 hover:text-text"
          >
            <Compass className="h-5 w-5" />
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">Join by Invite</TooltipContent>
      </Tooltip>

      <div className="mt-auto flex flex-col items-center gap-2 pt-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${resolvedTheme === 'ink' ? 'Paper' : 'Ink'} theme`}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] text-text-muted transition hover:bg-surface-2 hover:text-text"
            >
              {resolvedTheme === 'ink' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {resolvedTheme === 'ink' ? 'Paper theme' : 'Ink theme'}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              to="/dev/ui"
              aria-label="UI Gallery"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] text-text-muted transition hover:bg-surface-2 hover:text-text"
            >
              <Palette className="h-4 w-4" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right">UI Kit Gallery</TooltipContent>
        </Tooltip>
      </div>
    </nav>
  );
}
