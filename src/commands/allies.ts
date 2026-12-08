import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, discordTimestamp, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Ally {
  id?: string;
  name?: string;
  groupId?: number;
  notes?: string | null;
  representatives?: Array<{ username?: string | null }>;
  recentVisits?: Array<{ time?: string; name?: string }>;
}

interface AlliesResponse {
  allies?: Ally[];
  total?: number;
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("allies")
    .setDescription("List the alliances of the linked Orbit workspace"),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    await interaction.deferReply();

    const response = await orbitRequest<AlliesResponse>(config, "/allies");
    const allies = response.allies ?? [];

    const embed = baseEmbed(
      "Workspace allies",
      `${text(response.total ?? allies.length)} alliance(s).`,
    );

    if (allies.length === 0) {
      embed.addFields({ name: "No allies", value: "This workspace has no alliances yet." });
    } else {
      embed.addFields({
        name: "Alliances",
        value: truncate(
          allies
            .slice(0, 10)
            .map((ally) => {
              const reps = ally.representatives?.map((rep) => text(rep.username, "?")).join(", ");
              const lastVisit = ally.recentVisits?.[0]?.time;
              const parts = [`🤝 **${text(ally.name, "Unnamed ally")}** (group ${text(ally.groupId)})`];
              if (reps) parts.push(`   Reps: ${reps}`);
              if (lastVisit) parts.push(`   Last visit: ${discordTimestamp(lastVisit, "R")}`);
              return parts.join("\n");
            })
            .join("\n\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
