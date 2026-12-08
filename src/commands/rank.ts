import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, text } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface RankResponse {
  success?: boolean;
  message?: string;
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("rank")
    .setDescription("Rank a Roblox user through the linked Orbit workspace")
    .addStringOption((option) =>
      option
        .setName("user_id")
        .setDescription("The Roblox user ID to rank")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("role_id")
        .setDescription("The Roblox group role ID to assign")
        .setRequired(true),
    ),
  requiredPermissions: ["ManageRoles"],
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const userId = interaction.options.getString("user_id", true).trim();
    const roleId = interaction.options.getString("role_id", true).trim();

    if (!/^\d+$/.test(userId) || !/^\d+$/.test(roleId)) {
      await interaction.reply({
        content: "Both the user ID and role ID must be numeric.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();

    const response = await orbitRequest<RankResponse>(config, "/rank", {
      method: "PATCH",
      body: { userid: userId, roleid: roleId },
    });

    const embed = baseEmbed("User ranked")
      .setDescription(text(response.message, `User **${userId}** was ranked to role **${roleId}**.`))
      .addFields(
        { name: "User ID", value: userId, inline: true },
        { name: "Role ID", value: roleId, inline: true },
      )
      .setFooter({ text: "Orbit uses the workspace's OpenCloud configuration for this action." });

    await interaction.editReply({ embeds: [embed] });
  },
});
