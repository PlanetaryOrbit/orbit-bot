import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Role {
  id?: string;
  name?: string;
  color?: string | null;
  isOwnerRole?: boolean;
  permissions?: string[];
  groupRoles?: number[];
  quota?: Array<{ quota?: unknown; role?: unknown }>;
}

interface RolesResponse {
  data?: Role[];
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("roles")
    .setDescription("List roles in the linked Orbit workspace"),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    await interaction.deferReply();

    const response = await orbitRequest<RolesResponse>(config, "/roles");
    const roles = response.data ?? [];

    const embed = baseEmbed("Workspace roles", `${roles.length} role(s).`);

    if (roles.length === 0) {
      embed.addFields({ name: "No roles", value: "This workspace has no roles yet." });
    } else {
      embed.addFields({
        name: "Roles",
        value: truncate(
          roles
            .map((role) => {
              const perms = role.permissions?.length ?? 0;
              const groups = role.groupRoles?.length ?? 0;
              const owner = role.isOwnerRole ? " • **Owner**" : "";
              return `• **${text(role.name, "Unnamed")}**${owner} • ${perms} permission(s) • ${groups} group role(s)`;
            })
            .join("\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
