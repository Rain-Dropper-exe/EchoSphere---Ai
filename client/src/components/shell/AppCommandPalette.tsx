// client/src/components/shell/AppCommandPalette.tsx
// Global Ctrl/Cmd+K command palette wired to real Spaces, Rooms, People, and actions.

import {
  Hash,
  Home,
  Moon,
  Plus,
  Search,
  Sun,
  Users,
  Volume2,
} from 'lucide-react';
import {
  TERMS,
  type ChannelPublic,
  type ServerMemberPublic,
  type ServerSummary,
} from '@echosphere/shared';
import { useThemeStore } from '../../stores/themeStore';
import { CommandGroup, CommandItem, CommandPalette } from '../../ui';

interface AppCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaces: ServerSummary[];
  rooms: ChannelPublic[];
  people: ServerMemberPublic[];
  onGoHome: () => void;
  onSelectSpace: (spaceId: string) => void;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateSpace: () => void;
  onOpenSearch: () => void;
  onOpenPeople: () => void;
}

export default function AppCommandPalette({
  open,
  onOpenChange,
  spaces,
  rooms,
  people,
  onGoHome,
  onSelectSpace,
  onSelectRoom,
  onOpenCreateSpace,
  onOpenSearch,
  onOpenPeople,
}: AppCommandPaletteProps) {
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandPalette open={open} onOpenChange={onOpenChange}>
      <CommandGroup heading="Actions">
        <CommandItem value="go home friends direct messages" onSelect={() => run(onGoHome)}>
          <Home className="h-4 w-4 text-text-muted" />
          Go to Home (Friends &amp; DMs)
        </CommandItem>
        <CommandItem value="search messages" onSelect={() => run(onOpenSearch)}>
          <Search className="h-4 w-4 text-text-muted" />
          Search messages
        </CommandItem>
        <CommandItem value="create space" onSelect={() => run(onOpenCreateSpace)}>
          <Plus className="h-4 w-4 text-accent-2" />
          Create a new {TERMS.server.toLowerCase()}
        </CommandItem>
        <CommandItem value="toggle theme ink paper dark light" onSelect={() => run(toggleTheme)}>
          {resolvedTheme === 'ink' ? (
            <Sun className="h-4 w-4 text-accent" />
          ) : (
            <Moon className="h-4 w-4 text-accent" />
          )}
          Switch to {resolvedTheme === 'ink' ? 'Paper (light)' : 'Ink (dark)'} theme
        </CommandItem>
      </CommandGroup>

      {spaces.length > 0 && (
        <CommandGroup heading={TERMS.servers}>
          {spaces.map((space) => (
            <CommandItem
              key={space.id}
              value={`space ${space.name}`}
              onSelect={() => run(() => onSelectSpace(space.id))}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-surface-2 font-display text-[10px] font-bold">
                {space.name.slice(0, 2).toUpperCase()}
              </span>
              {space.name}
            </CommandItem>
          ))}
        </CommandGroup>
      )}

      {rooms.length > 0 && (
        <CommandGroup heading={TERMS.channels}>
          {rooms.map((room) => (
            <CommandItem
              key={room.id}
              value={`room ${room.name}`}
              onSelect={() => run(() => onSelectRoom(room.id))}
            >
              {room.type === 'VOICE' ? (
                <Volume2 className="h-4 w-4 text-text-muted" />
              ) : (
                <Hash className="h-4 w-4 text-text-muted" />
              )}
              {room.name}
            </CommandItem>
          ))}
        </CommandGroup>
      )}

      {people.length > 0 && (
        <CommandGroup heading={TERMS.members}>
          {people.map((person) => (
            <CommandItem
              key={person.userId}
              value={`person ${person.username}`}
              onSelect={() => run(onOpenPeople)}
            >
              <Users className="h-4 w-4 text-text-muted" />
              {person.username}
            </CommandItem>
          ))}
        </CommandGroup>
      )}
    </CommandPalette>
  );
}
