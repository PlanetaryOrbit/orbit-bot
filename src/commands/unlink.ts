import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { removeWorkspaceLink } from "../functions/orbit.js";

export default new Command({
  info: new SlashCommandBuilder()
    .setName("unlink")
    .setDescription("Remove this server's Orbit workspace link"),
  requiredPermissions: ["ManageGuild"],
  async execute(interaction) {
    if (!interaction.guildId) {
      await interaction.reply({
        content: "Use this command in a server.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const removed = await removeWorkspaceLink(interaction.guildId);

    await interaction.editReply({
      content: removed
        ? "This server is no longer linked to an Orbit workspace."
        : "This server wasn't linked to an Orbit workspace.",
    });
  },
});
