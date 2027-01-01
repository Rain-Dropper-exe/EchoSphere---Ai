// client/src/components/settings/ProfileCard.tsx
// Reusable EchoSphere profile card showing avatar, accent banner, display name, pronouns,
// bio, custom status, mutual Spaces, and quick social actions (Message, Add Friend, Block).

import { MessageSquare, ShieldBan, UserPlus } from 'lucide-react';
import { TERMS, type PublicProfileCard } from '@echosphere/shared';
import { Avatar, Badge, Button } from '../../ui';

interface ProfileCardProps {
  profile: PublicProfileCard;
  isSelf?: boolean;
  onMessage?: () => void;
  onAddFriend?: () => void;
  onBlock?: () => void;
}

export default function ProfileCard({
  profile,
  isSelf = false,
  onMessage,
  onAddFriend,
  onBlock,
}: ProfileCardProps) {
  const display = profile.displayName || profile.username;
  const accent = profile.accentColor || 'var(--es-accent)';

  return (
    <div className="w-full overflow-hidden rounded-[16px] border border-border bg-surface-1 shadow-elevated">
      <div className="h-16 w-full" style={{ backgroundColor: accent }} />

      <div className="px-5 pb-5">
        <div className="-mt-8 mb-3 flex items-end justify-between">
          <div className="rounded-full border-4 border-surface-1 bg-surface-1">
            <Avatar name={display} size="xl" />
          </div>
          {profile.isBot && <Badge variant="teal">Bot</Badge>}
        </div>

        <div className="space-y-0.5">
          <h3 className="font-display text-lg font-bold text-text">{display}</h3>
          <p className="text-xs text-text-muted">
            @{profile.username}
            {profile.pronouns ? ` · ${profile.pronouns}` : ''}
          </p>
        </div>

        {(profile.customStatusEmoji || profile.customStatusText) && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1 text-xs text-text">
            {profile.customStatusEmoji && <span>{profile.customStatusEmoji}</span>}
            {profile.customStatusText && <span>{profile.customStatusText}</span>}
          </div>
        )}

        {profile.bio && (
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-text">
            {profile.bio}
          </p>
        )}

        {profile.mutualSpaces.length > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Mutual {TERMS.servers} ({profile.mutualSpaces.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {profile.mutualSpaces.map((space) => (
                <Badge key={space.id} variant="outline">
                  {space.name}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {!isSelf && (onMessage || onAddFriend || onBlock) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
            {onMessage && (
              <Button size="sm" onClick={onMessage}>
                <MessageSquare className="h-3.5 w-3.5" /> Message
              </Button>
            )}
            {onAddFriend && (
              <Button size="sm" variant="secondary" onClick={onAddFriend}>
                <UserPlus className="h-3.5 w-3.5" /> Add Friend
              </Button>
            )}
            {onBlock && (
              <Button size="sm" variant="danger" onClick={onBlock}>
                <ShieldBan className="h-3.5 w-3.5" /> Block
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
