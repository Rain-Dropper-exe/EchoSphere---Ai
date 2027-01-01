// client/src/components/workspace/SpaceSettingsModal.tsx
// Tabbed Space settings overlay: Overview, Invites, Integrations (Webhooks/Dead-Letter for admins),
// and Appearance (Ink/Paper/System theme + Cozy/Compact message density).

import { hasPermission, TERMS, type ServerSummary } from '@echosphere/shared';
import { useState } from 'react';
import { useThemeStore, type DensityPreference, type ThemePreference } from '../../stores/themeStore';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../ui';
import InviteModal from './InviteModal';
import WebhooksModal from './WebhooksModal';

interface SpaceSettingsModalProps {
  space: ServerSummary;
  initialTab?: string;
  onClose: () => void;
  onDeleteSpace: () => Promise<void>;
}

export default function SpaceSettingsModal({
  space,
  initialTab = 'overview',
  onClose,
  onDeleteSpace,
}: SpaceSettingsModalProps) {
  const canManageInvites = hasPermission(space.role, 'invite:manage');
  const canManageIntegrations = hasPermission(space.role, 'bot:manage');
  const canDelete = hasPermission(space.role, 'server:delete');

  const theme = useThemeStore((s) => s.theme);
  const density = useThemeStore((s) => s.density);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  const [showInvitesSub, setShowInvitesSub] = useState(false);
  const [showWebhooksSub, setShowWebhooksSub] = useState(false);

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-2xl">
          <DialogTitle>{space.name} — Settings</DialogTitle>
          <DialogDescription>
            Manage invites, integrations, and your personal display preferences.
          </DialogDescription>

          <Tabs defaultValue={initialTab} className="mt-5">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              {canManageInvites && <TabsTrigger value="invites">Invites</TabsTrigger>}
              {canManageIntegrations && <TabsTrigger value="integrations">Integrations</TabsTrigger>}
              <TabsTrigger value="appearance">Appearance</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-4 space-y-4">
              <div className="rounded-[12px] border border-border bg-bg p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-text-muted">{TERMS.server} name</p>
                    <p className="mt-0.5 font-display text-lg font-semibold text-text">{space.name}</p>
                  </div>
                  <Badge variant="accent">{space.role}</Badge>
                </div>
                <p className="mt-3 font-mono text-xs text-text-muted">ID: {space.id}</p>
              </div>

              {canDelete && (
                <div className="rounded-[12px] border border-danger/40 bg-danger-soft p-4">
                  <p className="text-sm font-semibold text-danger">Danger zone</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Deleting this {TERMS.server.toLowerCase()} permanently removes its rooms and messages.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    className="mt-3"
                    onClick={() => void onDeleteSpace().then(onClose)}
                  >
                    Delete {TERMS.server}
                  </Button>
                </div>
              )}
            </TabsContent>

            {canManageInvites && (
              <TabsContent value="invites" className="mt-4">
                <div className="rounded-[12px] border border-border bg-bg p-4">
                  <p className="text-sm text-text-muted">
                    Create, copy, or revoke invite links for this {TERMS.server.toLowerCase()}.
                  </p>
                  <Button size="sm" className="mt-3" onClick={() => setShowInvitesSub(true)}>
                    Manage Invites
                  </Button>
                </div>
              </TabsContent>
            )}

            {canManageIntegrations && (
              <TabsContent value="integrations" className="mt-4">
                <div className="rounded-[12px] border border-border bg-bg p-4">
                  <p className="text-sm font-semibold text-text">Webhooks &amp; Queue Health</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Configure outgoing HMAC-SHA256 webhooks, inspect delivery attempts, and view dead-letter jobs.
                  </p>
                  <Button size="sm" className="mt-3" onClick={() => setShowWebhooksSub(true)}>
                    Open Webhooks Manager
                  </Button>
                </div>
              </TabsContent>
            )}

            <TabsContent value="appearance" className="mt-4 space-y-4">
              <div className="rounded-[12px] border border-border bg-bg p-4 space-y-3">
                <p className="text-sm font-semibold text-text">Theme</p>
                <div className="flex flex-wrap gap-2">
                  {(['system', 'ink', 'paper'] as ThemePreference[]).map((opt) => (
                    <Button
                      key={opt}
                      size="sm"
                      variant={theme === opt ? 'primary' : 'secondary'}
                      onClick={() => setTheme(opt)}
                      className="capitalize"
                    >
                      {opt}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-[12px] border border-border bg-bg p-4 space-y-3">
                <p className="text-sm font-semibold text-text">Message density</p>
                <div className="flex flex-wrap gap-2">
                  {(['cozy', 'compact'] as DensityPreference[]).map((opt) => (
                    <Button
                      key={opt}
                      size="sm"
                      variant={density === opt ? 'primary' : 'secondary'}
                      onClick={() => setDensity(opt)}
                      className="capitalize"
                    >
                      {opt}
                    </Button>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {showInvitesSub && (
        <InviteModal
          serverId={space.id}
          serverName={space.name}
          onClose={() => setShowInvitesSub(false)}
        />
      )}

      {showWebhooksSub && (
        <WebhooksModal
          serverId={space.id}
          serverName={space.name}
          onClose={() => setShowWebhooksSub(false)}
        />
      )}
    </>
  );
}
