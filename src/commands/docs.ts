import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, discordTimestamp, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Document {
  id?: string;
  name?: string;
  updatedAt?: string;
  author?: { username?: string | null } | null;
  roles?: Array<{ name?: string }>;
}

interface DocsResponse {
  documents?: Document[];
  total?: number;
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("docs")
    .setDescription("List documents in the linked Orbit workspace"),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    await interaction.deferReply();

    const response = await orbitRequest<DocsResponse>(config, "/docs");
    const documents = response.documents ?? [];

    const embed = baseEmbed(
      "Workspace documents",
      `${text(response.total ?? documents.length)} document(s).`,
    );

    if (documents.length === 0) {
      embed.addFields({ name: "No documents", value: "This workspace has no documents yet." });
    } else {
      embed.addFields({
        name: "Latest documents",
        value: truncate(
          documents
            .slice(0, 15)
            .map((doc) => {
              const roles = doc.roles?.length
                ? ` • ${doc.roles.map((role) => text(role.name, "?")).join(", ")}`
                : "";
              return `📄 **${text(doc.name, "Untitled")}** — updated ${discordTimestamp(doc.updatedAt, "R")} by ${text(doc.author?.username, "unknown")}${roles}`;
            })
            .join("\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
