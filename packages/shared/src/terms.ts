// Single source of truth for EchoSphere domain terminology.
// Every UI surface reads these labels instead of hardcoding nouns so terminology
// stays consistent and remains editable in one place.

export const TERMS = {
  server: 'Space',
  servers: 'Spaces',
  channel: 'Room',
  channels: 'Rooms',
  textChannel: 'Chat room',
  textChannels: 'Chat rooms',
  voiceChannel: 'Voice room',
  voiceChannels: 'Voice rooms',
  category: 'Section',
  categories: 'Sections',
  directMessage: 'Direct message',
  directMessages: 'Direct messages',
  role: 'Role',
  roles: 'Roles',
  members: 'People',
} as const;

export type TermKey = keyof typeof TERMS;
