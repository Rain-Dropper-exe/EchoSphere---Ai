// Single source of truth for all Redis key names used by the server.
// Centralizing key patterns here prevents typos, collisions between features, and
// undocumented TTLs as we add auth tokens, presence, rate limiting, and streams.

export const redisKeys = {
  // Active refresh token hash for a specific user session (TTL: 7 days).
  // Value: hex SHA-256 hash of the opaque refresh token secret.
  refreshToken: (userId: string, tokenId: string) => `refresh:${userId}:${tokenId}`,

  // Previously consumed (rotated) refresh token hash (TTL: 7 days).
  // If a client replays a tokenId found here, we know a refresh token was stolen
  // and immediately revoke every active refresh token belonging to that user.
  refreshTokenUsed: (userId: string, tokenId: string) => `refresh_used:${userId}:${tokenId}`,

  // Redis Set of all currently active tokenIds for a user (TTL: 7 days).
  // Used to revoke all sessions in one pass when reuse detection triggers.
  refreshUserSet: (userId: string) => `refresh_user:${userId}`,

  // Simple fixed-window IP rate limit counter for auth routes (TTL: window seconds).
  rateLimitAuth: (action: string, ip: string) => `rl:auth:${action}:${ip}`,

  // V4 Redis Stream carrying typed domain events (message.created, member.joined, ...).
  // Inspect in redis-cli with: XRANGE events - +
  eventsStream: 'events',

  // V4 Presence: per-tab heartbeat key (TTL: 35s). Keeps multi-tab online status accurate.
  presenceTab: (userId: string, socketId: string) => `presence:tab:${userId}:${socketId}`,

  // V4 Presence: Redis Set of active socketIds for a user (TTL: 60s safety net).
  presenceSockets: (userId: string) => `presence:sockets:${userId}`,

  // V4 Presence: Redis Set of currently online userIds inside a server.
  presenceServer: (serverId: string) => `presence:server:${serverId}`,

  // V4 Typing indicator key (TTL: 5s).
  typing: (channelId: string, userId: string) => `typing:${channelId}:${userId}`,

  // P2 2FA login challenge token (TTL: 5m). Value: userId waiting for TOTP verification.
  twoFactorChallenge: (challengeId: string) => `2fa:challenge:${challengeId}`,

  // P5 SSRF-safe link preview cache (TTL: 1h).
  linkPreview: (urlHash: string) => `linkpreview:${urlHash}`,
} as const;
