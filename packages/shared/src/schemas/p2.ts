// Shared P2 contract: profiles, custom status, presence preferences, account management,
// email verification/reset, active sessions, TOTP 2FA, and privacy/notification preferences.

import { z } from 'zod';
import { UserPublicSchema } from './auth.js';
import { WhoCanDmSchema, WhoCanFriendSchema } from './p3.js';

export const PresencePrefSchema = z.enum(['online', 'idle', 'dnd', 'invisible']);
export type PresencePref = z.infer<typeof PresencePrefSchema>;

export const ProfileUpdateRequestSchema = z.object({
  displayName: z.string().trim().min(1).max(40).nullable().optional(),
  bio: z.string().trim().max(190, 'Bio must be at most 190 characters').nullable().optional(),
  pronouns: z.string().trim().max(40).nullable().optional(),
  accentColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Accent color must be a 6-digit hex color')
    .nullable()
    .optional(),
  customStatusEmoji: z.string().trim().max(16).nullable().optional(),
  customStatusText: z.string().trim().max(80).nullable().optional(),
  customStatusExpiresAt: z.string().datetime().nullable().optional(),
  presencePref: PresencePrefSchema.optional(),
});
export type ProfileUpdateRequest = z.infer<typeof ProfileUpdateRequestSchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  username: z.string(),
  email: z.string().email().optional(),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  pronouns: z.string().nullable(),
  accentColor: z.string().nullable(),
  customStatusEmoji: z.string().nullable(),
  customStatusText: z.string().nullable(),
  customStatusExpiresAt: z.string().nullable(),
  presencePref: PresencePrefSchema,
  emailVerified: z.boolean(),
  totpEnabled: z.boolean(),
  isBot: z.boolean(),
  createdAt: z.string(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const PublicProfileCardSchema = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  pronouns: z.string().nullable(),
  accentColor: z.string().nullable(),
  customStatusEmoji: z.string().nullable(),
  customStatusText: z.string().nullable(),
  isBot: z.boolean(),
  createdAt: z.string(),
  mutualSpaces: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    }),
  ),
});
export type PublicProfileCard = z.infer<typeof PublicProfileCardSchema>;

// --- Account security & email ---

export const ChangeEmailRequestSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
export type ChangeEmailRequest = z.infer<typeof ChangeEmailRequestSchema>;

export const VerifyEmailTokenRequestSchema = z.object({
  token: z.string().min(10),
});
export type VerifyEmailTokenRequest = z.infer<typeof VerifyEmailTokenRequestSchema>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const DeleteAccountRequestSchema = z.object({
  password: z.string().min(1).optional(),
});
export type DeleteAccountRequest = z.infer<typeof DeleteAccountRequestSchema>;

// --- Sessions ---

export const SessionPublicSchema = z.object({
  id: z.string(),
  device: z.string(),
  ip: z.string(),
  lastUsedAt: z.string(),
  createdAt: z.string(),
  current: z.boolean().default(false),
});
export type SessionPublic = z.infer<typeof SessionPublicSchema>;

export const ListSessionsResponseSchema = z.object({
  sessions: z.array(SessionPublicSchema),
});
export type ListSessionsResponse = z.infer<typeof ListSessionsResponseSchema>;

// --- TOTP 2FA ---

export const TwoFactorSetupResponseSchema = z.object({
  secret: z.string(),
  otpauthUrl: z.string(),
  qrCodeDataUrl: z.string(),
});
export type TwoFactorSetupResponse = z.infer<typeof TwoFactorSetupResponseSchema>;

export const TwoFactorCodeRequestSchema = z.object({
  code: z.string().trim().min(6).max(16),
});
export type TwoFactorCodeRequest = z.infer<typeof TwoFactorCodeRequestSchema>;

export const TwoFactorEnableResponseSchema = z.object({
  enabled: z.boolean(),
  recoveryCodes: z.array(z.string()),
});
export type TwoFactorEnableResponse = z.infer<typeof TwoFactorEnableResponseSchema>;

export const TwoFactorDisableRequestSchema = z.object({
  password: z.string().min(1).optional(),
  code: z.string().trim().min(6).max(16).optional(),
});
export type TwoFactorDisableRequest = z.infer<typeof TwoFactorDisableRequestSchema>;

export const LoginChallengeResponseSchema = z.object({
  requires2FA: z.literal(true),
  challengeToken: z.string(),
});
export type LoginChallengeResponse = z.infer<typeof LoginChallengeResponseSchema>;

export const VerifyTwoFactorLoginRequestSchema = z.object({
  challengeToken: z.string().min(10),
  code: z.string().trim().min(6).max(16),
});
export type VerifyTwoFactorLoginRequest = z.infer<typeof VerifyTwoFactorLoginRequestSchema>;

export const LoginResultSchema = z.union([
  z.object({
    accessToken: z.string(),
    user: UserPublicSchema,
  }),
  LoginChallengeResponseSchema,
]);
export type LoginResult = z.infer<typeof LoginResultSchema>;

// --- Privacy & notification preferences ---

export const UserPreferencesSchema = z.object({
  allowDmsFromNonFriends: z.boolean(),
  showActivityStatus: z.boolean(),
  desktopNotifications: z.boolean(),
  soundNotifications: z.boolean(),
  mentionEmailNotifications: z.boolean(),
  whoCanDm: WhoCanDmSchema,
  whoCanFriend: WhoCanFriendSchema,
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const UpdatePreferencesRequestSchema = UserPreferencesSchema.partial();
export type UpdatePreferencesRequest = z.infer<typeof UpdatePreferencesRequestSchema>;
