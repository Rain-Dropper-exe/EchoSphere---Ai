// Single source of truth for all Redis key names used by the server.
// Centralizing key patterns here prevents typos, collisions between features, and
// undocumented TTLs as we add auth tokens, presence, rate limiting, and streams.

// V1 only runs `redis.ping()` in GET /ready and stores no keys in Redis.
// Future versions will add namespaced key builders here, for example:
//   refreshToken: (userId: string, tokenId: string) => `refresh:${userId}:${tokenId}`,
export const redisKeys = {} as const;
