import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { absoluteUrl, baseEmbed, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface WorkspaceResponse {
  workspace?: {
    groupId?: number;
    name?: string;
    customName?: string;
    description?: string;
    logo?: string;
    memberCount?: number;
    roles?: Array<{ id: string; name: string; groupRoles?: number[] }>;
  };
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("workspace")
    .setDescription("Show information about the linked Orbit workspace"),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    await interaction.deferReply();

    const data = await orbitRequest<WorkspaceResponse>(config, "");
    const workspace = data.workspace;

    if (!workspace) {
      await interaction.editReply("Orbit did not return any workspace information.");
      return;
    }

    const embed = baseEmbed(
      text(workspace.customName || workspace.name, `Workspace ${config.workspaceId}`),
      truncate(workspace.description || "No description set.", 700),
    )
      .addFields(
        { name: "Group ID", value: text(workspace.groupId ?? config.workspaceId), inline: true },
        { name: "Members", value: text(workspace.memberCount), inline: true },
        { name: "Roles", value: text(workspace.roles?.length ?? 0), inline: true },
      )
      .setFooter({ text: `Orbit • ${config.baseUrl}` });

    const logo = absoluteUrl(config.baseUrl, workspace.logo);
    if (logo) embed.setThumbnail(logo);

    const roles = (workspace.roles ?? [])
      .slice(0, 10)
      .map((role) => `• ${role.name}`)
      .join("\n");

    if (roles) embed.addFields({ name: "Workspace roles", value: truncate(roles, 1024) });

    await interaction.editReply({ embeds: [embed] });
  },
});
