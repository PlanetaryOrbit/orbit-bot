import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Department {
  id?: string;
  name?: string;
  color?: string | null;
}

interface DepartmentsResponse {
  data?: Department[];
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("departments")
    .setDescription("List departments in the linked Orbit workspace"),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    await interaction.deferReply();

    const response = await orbitRequest<DepartmentsResponse>(config, "/departments");
    const departments = response.data ?? [];

    const embed = baseEmbed("Workspace departments", `${departments.length} department(s).`);

    if (departments.length === 0) {
      embed.addFields({ name: "No departments", value: "This workspace has no departments yet." });
    } else {
      embed.addFields({
        name: "Departments",
        value: truncate(
          departments
            .map((department) => `• **${text(department.name, "Unnamed")}**${department.color ? ` • ${department.color}` : ""}`)
            .join("\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
