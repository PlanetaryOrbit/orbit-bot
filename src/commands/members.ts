import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { absoluteUrl, baseEmbed, number, text } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Member {
  userId?: number;
  username?: string | null;
  thumbnail?: string | null;
  role?: { id?: string; name?: string } | null;
}

interface MembersResponse {
  members?: Member[];
  total?: number;
}

const PAGE_SIZE = 10;

export default new Command({
  info: new SlashCommandBuilder()
    .setName("members")
    .setDescription("List the members of the linked Orbit workspace")
    .addStringOption((option) =>
      option
        .setName("search")
        .setDescription("Filter by username or role name")
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName("page")
        .setDescription("Page number")
        .setRequired(false)
        .setMinValue(1),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const search = interaction.options.getString("search")?.toLowerCase().trim();
    const page = interaction.options.getInteger("page") ?? 1;

    await interaction.deferReply();

    const data = await orbitRequest<MembersResponse>(config, "/members");
    const allMembers = (data.members ?? []).sort((a, b) =>
      text(a.username, "").localeCompare(text(b.username, "")),
    );

    const filtered = search
      ? allMembers.filter((member) => {
          const haystack = `${text(member.username, "")} ${text(member.role?.name, "")}`.toLowerCase();
          return haystack.includes(search);
        })
      : allMembers;

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const pageMembers = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

    const embed = baseEmbed(
      `Members${search ? ` matching “${search}”` : ""}`,
      `Showing **${pageMembers.length}** of **${filtered.length}** member(s).`,
    ).setFooter({ text: `Page ${safePage} of ${totalPages}` });

    if (pageMembers.length === 0) {
      embed.setDescription("No members matched that search.");
    } else {
      embed.addFields(
        pageMembers.map((member) => ({
          name: text(member.username, `User ${member.userId ?? "unknown"}`),
          value: [
            `ID: ${text(member.userId)}`,
            `Role: ${text(member.role?.name, "None")}`,
          ].join("\n"),
          inline: true,
        })),
      );
    }

    const thumbnail = absoluteUrl(
      config.baseUrl,
      pageMembers.find((member) => member.thumbnail)?.thumbnail,
    );
    if (thumbnail) embed.setThumbnail(thumbnail);

    embed.addFields({
      name: "Workspace total",
      value: number(data.total ?? allMembers.length).toLocaleString(),
      inline: true,
    });

    await interaction.editReply({ embeds: [embed] });
  },
});
