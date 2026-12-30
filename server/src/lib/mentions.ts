// Pure parsers for @mentions (processed asynchronously by the BullMQ worker)
// and /slash-command invocations (published as `command.invoked` domain events).

export interface ParsedMentions {
  hasEveryone: boolean;
  usernames: string[];
}

// Extracts `@everyone` and unique `@username` tokens from message text.
export function parseMentions(content: string): ParsedMentions {
  const hasEveryone = /(^|\s)@everyone(\b|$)/i.test(content);
  const usernameSet = new Set<string>();

  const regex = /(^|\s)@([a-zA-Z0-9._-]{2,32})/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const raw = match[2];
    if (!raw || raw.toLowerCase() === 'everyone') continue;
    usernameSet.add(raw);
  }

  return {
    hasEveryone,
    usernames: Array.from(usernameSet),
  };
}

export interface ParsedSlashCommand {
  name: string;
  args: string;
}

// Parses a leading `/command-name optional args...` message.
export function parseSlashCommand(content: string): ParsedSlashCommand | null {
  const trimmed = content.trim();
  const match = /^\/([a-z0-9-]{1,32})(?:\s+(.*))?$/i.exec(trimmed);
  if (!match || !match[1]) return null;
  return {
    name: match[1].toLowerCase(),
    args: (match[2] ?? '').trim(),
  };
}
