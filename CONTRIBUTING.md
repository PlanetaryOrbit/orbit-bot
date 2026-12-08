# Contributing to Orbit Bot

Thanks for taking the time to contribute! This guide covers local setup, the project layout, and
the conventions we use — including how custom emojis are handled now that the project is open
source.

## Requirements

- [Bun](https://bun.sh) 1.4 or newer
- A Discord application for testing, with the **Guild Members** privileged intent enabled
- Optional: access to an Orbit instance and API key for end-to-end testing

You do **not** need Node.js or a separate build step — Bun runs the TypeScript sources directly.

## Local setup

```bash
git clone https://github.com/PlanetaryOrbit/orbit-bot.git
cd orbit-bot
bun install
cp .env.example .env
```

Fill in `TOKEN` and `CLIENT_ID` in `.env`, then start the bot in watch mode:

```bash
bun run dev
```

Slash commands are registered globally at startup. For quick iteration, invite the bot to a test
server and enable the **Guild Members** intent in the Discord Developer Portal.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/index.ts` | Client setup, command/event loading, login |
| `src/commands/` | One file per slash command |
| `src/events/` | Discord gateway event handlers |
| `src/functions/` | Orbit API client, formatting, announcements, logging |
| `src/db/` | Drizzle schema, client, and startup migrations |
| `drizzle/` | Generated SQL migrations |
| `src/base/` | Shared command class, colors, env types, emojis |

## Adding a command

1. Create a file in `src/commands/` and export a `Command` instance as the default:

   ```ts
   import { SlashCommandBuilder } from "discord.js";
   import { Command } from "../base/classes/command.js";

   export default new Command({
     info: new SlashCommandBuilder()
       .setName("example")
       .setDescription("An example command"),
     async execute(interaction) {
       await interaction.reply("Hello from Orbit Bot!");
     },
   });
   ```

2. Use `requireOrbitConfig(interaction)` when the command needs the linked workspace. It replies
   with the standard "not linked" message and returns `null` when there is no link.
3. Defer the reply before making Orbit API calls, and let errors bubble up — the shared `Command`
   runner surfaces `OrbitApiError` messages to Discord.
4. Set `requiredPermissions` (for example `["ManageGuild"]`) for commands that change settings or
   state.
5. Commands are loaded automatically; you do not need to register them anywhere.
6. Update `README.md`: add the command to the table and document its options and Orbit endpoint.

## Custom emojis

The bot uses three custom emojis, all in `/info`:

| Key | Default | Used for |
| --- | --- | --- |
| `robot` | `<:robot:1578522166419390578>` | Bot Information field |
| `rocket` | `<:rocket:1578521882741837844>` | Quick start field |
| `heart` | `<:heart:1578520878986301604>` | Contributors field |

The defaults live in [`src/base/emojis.ts`](src/base/emojis.ts) and reference emojis uploaded to the
**official Orbit Discord server**. A self-hosted bot that is not in that server cannot render them.
Because of that:

- **Never hardcode** a custom emoji ID in a command. Import `Emojis` from `src/base/emojis.ts`
  and use `Emojis.<name>` instead.
- Every emoji must have an environment override (`EMOJI_ROBOT`, `EMOJI_ROCKET`, `EMOJI_HEART`)
  that accepts either custom emoji markup (`<:name:id>`) or plain unicode.
- If you add an emoji, add it to `DEFAULT_EMOJIS`, add the corresponding `EMOJI_*` variable to
  `src/base/types/env.ts` and `.env.example`, and document it in the README.
- Prefer providing a safe unicode fallback when the emoji is decorative rather than functional.
- Operators can override the defaults in `.env`:

  ```env
  EMOJI_ROBOT="<:robot:123456789012345678>"
  EMOJI_ROCKET="🚀"
  EMOJI_HEART="❤️"
  ```

## Database changes

The bot uses Drizzle with Bun SQLite.

1. Edit `src/db/schema.ts`.
2. Generate a migration with `bun run db:generate`.
3. Commit both the schema change and the generated files in `drizzle/`.
4. Migrations run automatically at startup, so no manual step is needed afterwards.

Do not commit local database files (`data/`, `*.db`, `*.db-wal`, `*.db-shm`) or manually edit
generated migrations unless you are fixing a broken migration.

## Checks

Before opening a pull request, run:

```bash
bun run typecheck
```

CI (`.github/workflows/ci.yml`) runs the same typecheck on every push to `main` and on pull
requests. If your change affects runtime behaviour, also test it against a real Discord server and
Orbit instance when possible.

## Pull requests

- Keep pull requests focused; split unrelated refactors into separate PRs.
- Update the README whenever you add or change a command, option, environment variable, or
  deployment step.
- Do not commit `.env` files, tokens, API keys, database files, or `.DS_Store`.
- Describe what changed, how you tested it, and any deployment considerations.

## Reporting security issues

Please do not open a public issue for leaked credentials or exploitable behaviour. Report the
problem privately to the maintainers instead, and rotate any exposed keys.
