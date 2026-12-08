type EmojiKey = "robot" | "rocket" | "heart";

/**
 * Emojis used by the bot. The defaults reference emojis from the official
 * Orbit Discord server, so self-hosted copies should override them through
 * the EMOJI_* environment variables (see README and CONTRIBUTING.md).
 */
const DEFAULT_EMOJIS: Record<EmojiKey, string> = {
  robot: "<:robot:1578522166419390578>",
  rocket: "<:rocket:1578521882741837844>",
  heart: "<:heart:1578520878986301604>",
};

function resolveEmoji(key: EmojiKey, value: string | undefined): string {
  const override = value?.trim();
  return override || DEFAULT_EMOJIS[key];
}

export const Emojis = {
  robot: resolveEmoji("robot", process.env.EMOJI_ROBOT),
  rocket: resolveEmoji("rocket", process.env.EMOJI_ROCKET),
  heart: resolveEmoji("heart", process.env.EMOJI_HEART),
} as const;
