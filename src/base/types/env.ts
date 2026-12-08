import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());

const envSchema = z.object({
  TOKEN: z.string().min(1),
  CLIENT_ID: z.string().min(1),
  GUILD_ID: z.string().optional().default(""),
  ORBIT_BASE_URL: optionalUrl,
  ORBIT_URL: optionalUrl,
  ORBIT_WORKSPACE_ID: optionalString,
  ORBIT_API_KEY: optionalString,

  // Optional fallback for servers that do not configure announcements in Discord.
  SESSION_ANNOUNCEMENTS_CHANNEL_ID: optionalString,
  SESSION_ANNOUNCEMENTS_ROLE_ID: optionalString,
  SESSION_ANNOUNCEMENTS_INTERVAL_MINUTES: optionalString,

  // Optional overrides for the emojis used by /info. Accepts custom emoji
  // markup (<:name:id>) or plain unicode.
  EMOJI_ROBOT: optionalString,
  EMOJI_ROCKET: optionalString,
  EMOJI_HEART: optionalString,

  // Drizzle / Bun SQLite database file.
  DATABASE_PATH: z.preprocess(
    emptyToUndefined,
    z.string().optional().default("./data/orbit-bot.db"),
  ),
});

declare global {
  namespace NodeJS {
    interface ProcessEnv extends z.infer<typeof envSchema> {}
  }
}

const result = envSchema.safeParse(process.env);

if (!result.success) {
  result.error.issues.forEach((issue) => {
    console.log(`Missing or invalid env var: ${issue.path.join(".")} — ${issue.message}`);
  });
  process.exit(1);
}

Object.assign(process.env, result.data);
