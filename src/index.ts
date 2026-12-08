import path from "path";
import fs from "fs";
import chalk from "chalk";
import "dotenv/config";
import "./base/types/env";
import "./db/index.js";
import type { Command } from "./base/classes/command";
import { Client, Collection, GatewayIntentBits } from "discord.js";
import { pathToFileURL } from "url";
import { logger } from "./functions/logger";
import { loadCommands } from "./functions/loadCommands";

export const client = new Client({
    intents: [
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.Guilds
    ]
}) as Client & { commands: Collection<string, Command>};

client.commands = new Collection();

const commandsPath = path.join(__dirname, "commands");
const commandFiles = fs
  .readdirSync(commandsPath)
  .filter((file) => file.endsWith(".js") || file.endsWith(".ts"));

const eventsPath = path.join(__dirname, "events");
const eventFiles = fs
  .readdirSync(eventsPath)
  .filter((file) => file.endsWith(".js") || file.endsWith(".ts"));

(async () => {
    for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = (await import(pathToFileURL(filePath).href)).default;
    if (command != undefined && Object.keys(command).length !== 0) {
      client.commands!.set(command.data.name, command);
      logger.deploy(`Loaded command ${chalk.bold(file.replace(/\.[jt]s$/, ''))}`);
    } else {
      logger.warn(`Couldn't load command ${chalk.bold(file.replace(/\.[jt]s$/, ''))}`);
    }
  }

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const { once, name, execute } = (await import(pathToFileURL(filePath).href))
      .default;
    if (once) {
      client.once(name, (...args) => execute(client, ...args));
    } else {
      client.on(name, (...args) => execute(client, ...args));
    }
    logger.deploy(`Loaded event ${file.replace(/\.[jt]s$/, '')}`);
  }
  await loadCommands();
  await client.login(process.env.TOKEN)
})();