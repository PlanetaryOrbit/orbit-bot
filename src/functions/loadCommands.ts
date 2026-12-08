import {
  Collection,
  REST,
  Routes,
  SlashCommandBuilder,
} from "discord.js";
import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import { pathToFileURL } from "url";
import { logger } from "./logger.js";
import { client } from "../index.js";
import { Command } from "../base/classes/command.js";

export async function loadCommands(): Promise<void> {
  client.commands = new Collection<string, Command>();

  const commandsPath = path.join(__dirname, "..", "commands");

  if (!fs.existsSync(commandsPath)) {
    logger.fatal(`Commands directory not found: ${commandsPath}`);
    return;
  }

  const commandFiles = fs
    .readdirSync(commandsPath)
    .filter((file) => file.endsWith(".ts") ||file.endsWith(".js"));

  if (commandFiles.length === 0) {
    logger.warn("No command files found — nothing to register.");
    return;
  }

  const commandData: ReturnType<SlashCommandBuilder["toJSON"]>[] = [];

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = (await import(pathToFileURL(filePath).href)).default;

    if (!command?.data || !command?.execute) {
      logger.warn(`Skipping ${file} - missing data or execute`);
      continue;
    }

    client.commands.set(command.data.name, command);
    commandData.push(command.data.toJSON());
  }

  logger.info(`Registering ${commandData.length} command(s)...`);

  const rest = new REST().setToken(process.env.TOKEN!);

  try {
    logger.info(`Loading commands...`);
      await rest.put(
        Routes.applicationCommands(process.env.CLIENT_ID!),
        { body: commandData }
      );
    logger.info("Completed!");
  } catch (err) {
    logger.fatal("An error occurred while loading commands", err);
  }
}