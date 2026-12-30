// Time-sortable unique ID generator using ULID (Universally Unique Lexicographically Sortable ID).
// ULIDs encode a 48-bit millisecond timestamp in the prefix followed by 80 bits of randomness,
// so sorting by `id` orders records chronologically and makes cursor pagination fast and safe.

import { ulid } from 'ulid';

export function createId(): string {
  return ulid();
}
