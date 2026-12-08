import {
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, text } from "../functions/format.js";
import {
  normalizeBaseUrl,
  orbitRequest,
  saveWorkspaceLink,
  type OrbitConfig,
} from "../functions/orbit.js";

export default new Command({
  info: new SlashCommandBuilder()
    .setName("link")
    .setDescription("Link this Discord server to an Orbit workspace")
    .addIntegerOption((option) =>
      option
        .setName("workspace")
        .setDescription("The Orbit workspace / Roblox group ID")
        .setRequired(true)
        .setMinValue(1),
    )
    .addStringOption((option) =>
      option
        .setName("url")
        .setDescription("Your Orbit instance URL (defaults to ORBIT_BASE_URL)")
        .setRequired(false),
    )
    .addStringOption((option) =>
      option
        .setName("api_key")
        .setDescription("An Orbit API key (orbit_...). Defaults to ORBIT_API_KEY")
        .setRequired(false),
    ),
  requiredPermissions: ["ManageGuild"],
  async execute(interaction) {
    if (!interaction.guildId) {
      await interaction.reply({
        content: "Use this command in a server.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const workspaceId = interaction.options.getInteger("workspace", true);
    const rawUrl =
      interaction.options.getString("url") ??
      process.env.ORBIT_BASE_URL ??
      process.env.ORBIT_URL ??
      "http://localhost:3000";
    const apiKey =
      interaction.options.getString("api_key") ??
      process.env.ORBIT_API_KEY ??
      undefined;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const config: OrbitConfig = {
      baseUrl: normalizeBaseUrl(rawUrl),
      workspaceId,
      apiKey,
    };

    const workspaceResponse = await orbitRequest<{
      success: boolean;
      workspace?: { name?: string; customName?: string; memberCount?: number };
    }>(config, "");

    if (apiKey) {
      await orbitRequest(config, "/birthdays", { query: { days: 1 } });
    }

    await saveWorkspaceLink(interaction.guildId!, config, interaction.user.id);

    const workspace = workspaceResponse.workspace;
    const embed = baseEmbed("Workspace linked", `This server is now linked to **${text(
      workspace?.customName || workspace?.name || workspaceId,
    )}**.`)
      .addFields(
        { name: "Instance URL", value: truncateUrl(config.baseUrl), inline: true },
        { name: "Workspace ID", value: String(workspaceId), inline: true },
        {
          name: "API key",
          value: apiKey ? "Configured" : "Not set (public endpoints only)",
          inline: true,
        },
      )
      .setFooter({ text: "Server admins can change this at any time with /link" });

    if (workspace?.memberCount !== undefined) {
      embed.addFields({
        name: "Members",
        value: String(workspace.memberCount),
        inline: true,
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});

function truncateUrl(url: string): string {
  return url.length > 100 ? `${url.slice(0, 99)}…` : url;
}
