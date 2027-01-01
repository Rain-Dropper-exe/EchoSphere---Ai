// client/src/pages/UiGalleryPage.tsx
// Dev-only component gallery (/dev/ui) showcasing every EchoSphere UI primitive in Ink & Paper themes.

import { Bell, Hash, Moon, Search, Sparkles, Sun, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { APP_NAME, TERMS } from '@echosphere/shared';
import { useThemeStore } from '../stores/themeStore';
import {
  Avatar,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  IconButton,
  Input,
  Kbd,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  Skeleton,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from '../ui';

export default function UiGalleryPage() {
  const theme = useThemeStore((s) => s.theme);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const density = useThemeStore((s) => s.density);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  const [switchOn, setSwitchOn] = useState(true);
  const [checked, setChecked] = useState(true);
  const [volume, setVolume] = useState([70]);

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-1/90 px-6 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link to="/" className="font-display text-lg font-bold text-text hover:text-accent">
            {APP_NAME}
          </Link>
          <Badge variant="accent">UI Kit Gallery</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={resolvedTheme === 'ink' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTheme('ink')}
          >
            <Moon className="h-3.5 w-3.5" />
            Ink
          </Button>
          <Button
            variant={resolvedTheme === 'paper' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTheme('paper')}
          >
            <Sun className="h-3.5 w-3.5" />
            Paper
          </Button>
          <Button
            variant={theme === 'system' ? 'teal' : 'ghost'}
            size="sm"
            onClick={() => setTheme('system')}
          >
            System
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDensity(density === 'cozy' ? 'compact' : 'cozy')}
          >
            Density: {density}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Buttons &amp; Badges</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-surface-1 p-5">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="teal">Teal</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button disabled>Disabled</Button>
            <IconButton label="Search">
              <Search className="h-4 w-4" />
            </IconButton>
            <IconButton label="Alerts" active>
              <Bell className="h-4 w-4" />
            </IconButton>
            <Kbd>Ctrl K</Kbd>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>Default</Badge>
            <Badge variant="accent">Amber</Badge>
            <Badge variant="teal">Teal</Badge>
            <Badge variant="success">Online</Badge>
            <Badge variant="danger">Alert</Badge>
            <Badge variant="outline">Outline</Badge>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Avatars &amp; Presence</h2>
          <div className="flex flex-wrap items-center gap-5 rounded-[14px] border border-border bg-surface-1 p-5">
            <Avatar name="Maya Lin" size="sm" online />
            <Avatar name="Devon Brooks" size="md" online={false} />
            <Avatar name="Aria Patel" size="lg" online speaking />
            <Avatar name="Echo Studio" size="lg" rounded="tile" />
            <Avatar name="Kai" size="xl" online />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Forms &amp; Controls</h2>
          <div className="grid grid-cols-1 gap-5 rounded-[14px] border border-border bg-surface-1 p-5 md:grid-cols-2">
            <div className="space-y-3">
              <Input placeholder={`Search ${TERMS.channels.toLowerCase()}…`} />
              <Input invalid defaultValue="invalid value" />
              <Textarea placeholder="Write a message…" />
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm">Notifications</span>
                <Switch checked={switchOn} onCheckedChange={setSwitchOn} />
              </div>
              <div className="flex items-center gap-2.5">
                <Checkbox id="gallery-check" checked={checked} onCheckedChange={setChecked} />
                <label htmlFor="gallery-check" className="text-sm">
                  Auto-play voice room cues
                </label>
              </div>
              <div className="space-y-1">
                <span className="text-xs text-text-muted">Output volume: {volume[0]}%</span>
                <Slider value={volume} onValueChange={setVolume} max={100} />
              </div>
              <Select defaultValue="text">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">{TERMS.textChannel}</SelectItem>
                  <SelectItem value="voice">{TERMS.voiceChannel}</SelectItem>
                </SelectContent>
              </Select>
              <RadioGroup defaultValue="cozy" className="flex gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="cozy" /> Cozy
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="compact" /> Compact
                </label>
              </RadioGroup>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Tabs &amp; Overlays</h2>
          <div className="space-y-4 rounded-[14px] border border-border bg-surface-1 p-5">
            <Tabs defaultValue="chat">
              <TabsList>
                <TabsTrigger value="chat">
                  <Hash className="mr-1.5 h-3.5 w-3.5" /> {TERMS.textChannels}
                </TabsTrigger>
                <TabsTrigger value="voice">
                  <Volume2 className="mr-1.5 h-3.5 w-3.5" /> {TERMS.voiceChannels}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="chat" className="pt-3 text-sm text-text-muted">
                Chat room list preview inside tabs.
              </TabsContent>
              <TabsContent value="voice" className="pt-3 text-sm text-text-muted">
                Voice room list preview inside tabs.
              </TabsContent>
            </Tabs>

            <div className="flex flex-wrap gap-2.5">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary" size="sm">Open Dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogTitle>Example Dialog</DialogTitle>
                  <DialogDescription>
                    Focus is trapped, Escape closes, and backdrop adapts to Ink/Paper.
                  </DialogDescription>
                </DialogContent>
              </Dialog>

              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="secondary" size="sm">Open Sheet</Button>
                </SheetTrigger>
                <SheetContent side="right">
                  <SheetTitle>Context Drawer</SheetTitle>
                  <p className="mt-2 text-sm text-text-muted">
                    Slide-over panel on desktop, bottom sheet on mobile.
                  </p>
                </SheetContent>
              </Sheet>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="secondary" size="sm">Popover</Button>
                </PopoverTrigger>
                <PopoverContent>
                  <p className="text-sm font-semibold">Quick info</p>
                  <p className="mt-1 text-xs text-text-muted">Anchored floating surface.</p>
                </PopoverContent>
              </Popover>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm">Menu</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem>Invite people</DropdownMenuItem>
                  <DropdownMenuItem>{TERMS.server} settings</DropdownMenuItem>
                  <DropdownMenuItem danger>Leave {TERMS.server.toLowerCase()}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="secondary" size="sm">Hover Tooltip</Button>
                </TooltipTrigger>
                <TooltipContent>Tooltip using Radix primitive</TooltipContent>
              </Tooltip>

              <Button
                variant="teal"
                size="sm"
                onClick={() => toast.success(`${APP_NAME} toast notification`)}
              >
                Trigger Toast
              </Button>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Skeleton &amp; Empty State</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-[14px] border border-border bg-surface-1 p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3.5 w-4/5" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
            </div>
            <div className="rounded-[14px] border border-border bg-surface-1">
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title={`No ${TERMS.channels.toLowerCase()} yet`}
                description={`Create your first ${TERMS.textChannel.toLowerCase()} to begin.`}
                action={<Button size="sm">Create {TERMS.channel}</Button>}
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
