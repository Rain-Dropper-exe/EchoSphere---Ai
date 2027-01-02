// client/src/components/settings/SettingsModal.tsx
// Full EchoSphere Settings overlay (/settings/:tab?) with 6 API-backed sections:
// Profile (w/ live preview), Account, Appearance, Preferences, Sessions, and Security (TOTP 2FA).

import { Laptop, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  PresencePref,
  SessionPublic,
  TwoFactorSetupResponse,
  UserPreferences,
  UserProfile,
} from '@echosphere/shared';
import {
  changeEmailApi,
  changePasswordApi,
  deleteAccountApi,
  disableTwoFactorApi,
  enableTwoFactorApi,
  getMyProfileApi,
  getPreferencesApi,
  listSessionsApi,
  revokeOtherSessionsApi,
  revokeSessionApi,
  setupTwoFactorApi,
  updateMyProfileApi,
  updatePreferencesApi,
} from '../../lib/p2Api';
import { logoutApi } from '../../lib/api';
import { useThemeStore, type DensityPreference, type ThemePreference } from '../../stores/themeStore';
import { useVoiceStore } from '../../stores/voiceStore';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from '../../ui';
import ProfileCard from './ProfileCard';

interface SettingsModalProps {
  initialTab?: string;
  onClose: () => void;
}

const PRESENCE_OPTIONS: PresencePref[] = ['online', 'idle', 'dnd', 'invisible'];

export default function SettingsModal({ initialTab = 'profile', onClose }: SettingsModalProps) {
  const navigate = useNavigate();
  const leaveVoice = useVoiceStore((s) => s.leave);

  const theme = useThemeStore((s) => s.theme);
  const density = useThemeStore((s) => s.density);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [sessions, setSessions] = useState<SessionPublic[]>([]);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [pronouns, setPronouns] = useState('');
  const [accentColor, setAccentColor] = useState('#F5A524');
  const [statusEmoji, setStatusEmoji] = useState('');
  const [statusText, setStatusText] = useState('');
  const [presencePref, setPresencePref] = useState<PresencePref>('online');

  // Account forms
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  // 2FA state
  const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorSetupResponse | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableCode, setDisableCode] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [p, pr, s] = await Promise.all([
        getMyProfileApi(),
        getPreferencesApi(),
        listSessionsApi(),
      ]);
      setProfile(p);
      setDisplayName(p.displayName ?? '');
      setBio(p.bio ?? '');
      setPronouns(p.pronouns ?? '');
      setAccentColor(p.accentColor ?? '#F5A524');
      setStatusEmoji(p.customStatusEmoji ?? '');
      setStatusText(p.customStatusText ?? '');
      setPresencePref(p.presencePref);
      setPrefs(pr);
      setSessions(s);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load settings.');
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const updated = await updateMyProfileApi({
        displayName: displayName.trim() || null,
        bio: bio.trim() || null,
        pronouns: pronouns.trim() || null,
        accentColor: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : null,
        customStatusEmoji: statusEmoji.trim() || null,
        customStatusText: statusText.trim() || null,
        presencePref,
      });
      setProfile(updated);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const handleChangeEmail = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await changeEmailApi({ newEmail, password: emailPassword });
      setNewEmail('');
      setEmailPassword('');
      toast.success('Verification email sent to your new address (check Mailpit).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change email.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await changePasswordApi({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated and other sessions revoked.');
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change password.');
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteAccountApi({ password: deletePassword || undefined });
      leaveVoice();
      await logoutApi().catch(() => undefined);
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete account.');
    }
  };

  const handleTogglePref = async (
    key: keyof UserPreferences,
    value: UserPreferences[keyof UserPreferences],
  ) => {
    if (!prefs) return;
    const optimistic = { ...prefs, [key]: value };
    setPrefs(optimistic);
    try {
      const saved = await updatePreferencesApi({ [key]: value });
      setPrefs(saved);
    } catch (err) {
      setPrefs(prefs);
      toast.error(err instanceof Error ? err.message : 'Failed to update preference.');
    }
  };

  const handleStart2FA = async () => {
    try {
      const setup = await setupTwoFactorApi();
      setTwoFactorSetup(setup);
      setRecoveryCodes(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start 2FA setup.');
    }
  };

  const handleEnable2FA = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const result = await enableTwoFactorApi(verifyCode.trim());
      setRecoveryCodes(result.recoveryCodes);
      setTwoFactorSetup(null);
      setVerifyCode('');
      setProfile((prev) => (prev ? { ...prev, totpEnabled: true } : prev));
      toast.success('Two-factor authentication enabled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid 2FA code.');
    }
  };

  const handleDisable2FA = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await disableTwoFactorApi({ code: disableCode.trim() || undefined });
      setDisableCode('');
      setProfile((prev) => (prev ? { ...prev, totpEnabled: false } : prev));
      toast.success('Two-factor authentication disabled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not disable 2FA.');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogTitle>Settings</DialogTitle>
        <DialogDescription>
          Manage your profile, account security, sessions, and appearance.
        </DialogDescription>

        <Tabs defaultValue={initialTab} className="mt-5">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
            <TabsTrigger value="appearance">Appearance</TabsTrigger>
            <TabsTrigger value="preferences">Preferences</TabsTrigger>
            <TabsTrigger value="sessions">Sessions</TabsTrigger>
            <TabsTrigger value="security">Security (2FA)</TabsTrigger>
          </TabsList>

          {/* Profile */}
          <TabsContent value="profile" className="mt-5">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_280px]">
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Display Name
                    </label>
                    <Input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={profile?.username ?? 'Display name'}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Pronouns
                    </label>
                    <Input
                      value={pronouns}
                      onChange={(e) => setPronouns(e.target.value)}
                      placeholder="they/them"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                    Bio ({bio.length}/190)
                  </label>
                  <Textarea
                    maxLength={190}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Tell people a bit about yourself…"
                  />
                </div>

                <div className="grid grid-cols-[80px_1fr] gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Emoji
                    </label>
                    <Input
                      value={statusEmoji}
                      onChange={(e) => setStatusEmoji(e.target.value)}
                      placeholder="☕"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Custom Status
                    </label>
                    <Input
                      value={statusText}
                      onChange={(e) => setStatusText(e.target.value)}
                      placeholder="Building EchoSphere"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Accent
                    </label>
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-9 w-16 cursor-pointer rounded-[8px] border border-border bg-bg p-1"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase text-text-muted">
                      Presence
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESENCE_OPTIONS.map((opt) => (
                        <Button
                          key={opt}
                          type="button"
                          size="sm"
                          variant={presencePref === opt ? 'primary' : 'secondary'}
                          onClick={() => setPresencePref(opt)}
                          className="capitalize"
                        >
                          {opt}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                <Button type="submit">Save Profile</Button>
              </form>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                  Live Preview
                </p>
                <ProfileCard
                  isSelf
                  profile={{
                    id: profile?.id ?? '',
                    username: profile?.username ?? 'you',
                    displayName: displayName || null,
                    bio: bio || null,
                    pronouns: pronouns || null,
                    accentColor: accentColor || null,
                    customStatusEmoji: statusEmoji || null,
                    customStatusText: statusText || null,
                    isBot: profile?.isBot ?? false,
                    createdAt: profile?.createdAt ?? new Date().toISOString(),
                    mutualSpaces: [],
                  }}
                />
              </div>
            </div>
          </TabsContent>

          {/* Account */}
          <TabsContent value="account" className="mt-5 space-y-5">
            {profile && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border bg-bg p-4">
                <div>
                  <p className="text-xs uppercase text-text-muted">Email</p>
                  <p className="text-sm font-medium text-text">{profile.email ?? '—'}</p>
                </div>
                <Badge variant={profile.emailVerified ? 'success' : 'accent'}>
                  {profile.emailVerified ? 'Verified' : 'Unverified'}
                </Badge>
              </div>
            )}

            <form
              onSubmit={(e) => void handleChangeEmail(e)}
              className="space-y-3 rounded-[12px] border border-border bg-bg p-4"
            >
              <h3 className="text-sm font-semibold text-text">Change email</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="email"
                  required
                  placeholder="new@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                <Input
                  type="password"
                  required
                  placeholder="Current password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm">Update Email</Button>
            </form>

            <form
              onSubmit={(e) => void handleChangePassword(e)}
              className="space-y-3 rounded-[12px] border border-border bg-bg p-4"
            >
              <h3 className="text-sm font-semibold text-text">Change password</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password (8+ chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <Button type="submit" size="sm">Update Password</Button>
            </form>

            <div className="space-y-3 rounded-[12px] border border-danger/40 bg-danger-soft p-4">
              <h3 className="text-sm font-semibold text-danger">Delete account</h3>
              <p className="text-xs text-text-muted">
                This permanently removes your account and signs you out everywhere.
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  type="password"
                  placeholder="Confirm password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
                <Button variant="danger" size="sm" onClick={() => void handleDeleteAccount()}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* Appearance */}
          <TabsContent value="appearance" className="mt-5 space-y-4">
            <div className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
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

            <div className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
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

          {/* Preferences */}
          <TabsContent value="preferences" className="mt-5 space-y-4">
            {prefs && (
              <>
                <div className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                    Privacy
                  </p>
                  <div className="space-y-2">
                    <p className="text-sm text-text">Who can send you direct messages</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['everyone', 'Everyone'],
                          ['shared_space', 'Shared Space'],
                          ['friends_only', 'Friends only'],
                          ['nobody', 'Nobody'],
                        ] as const
                      ).map(([value, label]) => (
                        <Button
                          key={value}
                          type="button"
                          size="sm"
                          variant={prefs.whoCanDm === value ? 'primary' : 'secondary'}
                          onClick={() => void handleTogglePref('whoCanDm', value)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2 pt-1">
                    <p className="text-sm text-text">Who can send you friend requests</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['everyone', 'Everyone'],
                          ['friends_of_friends', 'Friends of friends'],
                          ['nobody', 'Nobody'],
                        ] as const
                      ).map(([value, label]) => (
                        <Button
                          key={value}
                          type="button"
                          size="sm"
                          variant={prefs.whoCanFriend === value ? 'primary' : 'secondary'}
                          onClick={() => void handleTogglePref('whoCanFriend', value)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
                  {(
                    [
                      ['allowDmsFromNonFriends', 'Allow direct messages from non-friends'],
                      ['showActivityStatus', 'Show activity status'],
                      ['desktopNotifications', 'Desktop notifications'],
                      ['soundNotifications', 'Sound notifications'],
                      ['mentionEmailNotifications', 'Email me on mentions'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="flex items-center justify-between gap-4 py-1">
                      <span className="text-sm text-text">{label}</span>
                      <Switch
                        checked={prefs[key]}
                        onCheckedChange={(v) => void handleTogglePref(key, v)}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
          </TabsContent>

          {/* Sessions */}
          <TabsContent value="sessions" className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-text-muted">{sessions.length} active session(s)</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void revokeOtherSessionsApi()
                    .then(() => toast.success('Signed out other devices.'))
                    .then(loadAll)
                }
              >
                <LogOut className="h-3.5 w-3.5" /> Log out everywhere else
              </Button>
            </div>

            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-bg px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <Laptop className="h-5 w-5 text-text-muted" />
                    <div>
                      <p className="text-sm font-medium text-text">
                        {s.device} {s.current && <Badge variant="success">This device</Badge>}
                      </p>
                      <p className="text-xs text-text-muted">
                        IP {s.ip} · Last active {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  {!s.current && (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => void revokeSessionApi(s.id).then(loadAll)}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </TabsContent>

          {/* Security (TOTP 2FA) */}
          <TabsContent value="security" className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-[12px] border border-border bg-bg p-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-accent-2" />
                <div>
                  <p className="text-sm font-semibold text-text">Two-factor authentication (TOTP)</p>
                  <p className="text-xs text-text-muted">
                    Protect your account with an authenticator app and recovery codes.
                  </p>
                </div>
              </div>
              <Badge variant={profile?.totpEnabled ? 'success' : 'outline'}>
                {profile?.totpEnabled ? 'Enabled' : 'Disabled'}
              </Badge>
            </div>

            {!profile?.totpEnabled && !twoFactorSetup && (
              <Button onClick={() => void handleStart2FA()}>Enable 2FA</Button>
            )}

            {twoFactorSetup && (
              <form
                onSubmit={(e) => void handleEnable2FA(e)}
                className="space-y-4 rounded-[12px] border border-border bg-bg p-4"
              >
                <p className="text-sm text-text">
                  Scan this QR code with your authenticator app, then enter the 6-digit code below.
                </p>
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  <img
                    src={twoFactorSetup.qrCodeDataUrl}
                    alt="2FA QR Code"
                    className="h-40 w-40 rounded-[12px] border border-border bg-white p-2"
                  />
                  <div className="space-y-2 text-xs text-text-muted">
                    <p>Manual secret key:</p>
                    <code className="block break-all rounded bg-surface-1 px-2.5 py-1.5 font-mono text-text">
                      {twoFactorSetup.secret}
                    </code>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Input
                    required
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="123456"
                    className="max-w-[180px] font-mono tracking-widest"
                  />
                  <Button type="submit">Verify &amp; Enable</Button>
                </div>
              </form>
            )}

            {recoveryCodes && (
              <div className="rounded-[12px] border border-success/40 bg-success-soft p-4">
                <p className="text-sm font-semibold text-success">
                  Save these recovery codes somewhere safe (shown once):
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {recoveryCodes.map((code) => (
                    <code
                      key={code}
                      className="rounded bg-bg px-2 py-1 text-center font-mono text-xs text-text"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {profile?.totpEnabled && (
              <form
                onSubmit={(e) => void handleDisable2FA(e)}
                className="flex flex-wrap items-center gap-2 rounded-[12px] border border-danger/30 bg-danger-soft p-4"
              >
                <Input
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="6-digit code to disable"
                  className="max-w-[220px] font-mono"
                />
                <Button type="submit" variant="danger" size="sm">
                  Disable 2FA
                </Button>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
