import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, discordTimestamp, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Notice {
  id?: string;
  username?: string | null;
  userId?: string | number;
  reason?: string;
  startTime?: string;
  endTime?: string;
  approved?: boolean;
  reviewed?: boolean;
  revoked?: boolean;
  reviewComment?: string | null;
}

interface NoticesResponse {
  data?: Notice[];
}

const STATUS_CHOICES = [
  { name: "Active", value: "active" },
  { name: "Pending review", value: "pending" },
  { name: "Approved", value: "approved" },
  { name: "Revoked", value: "revoked" },
  { name: "All", value: "all" },
] as const;

export default new Command({
  info: new SlashCommandBuilder()
    .setName("notices")
    .setDescription("List inactivity notices in the linked Orbit workspace")
    .addStringOption((option) =>
      option
        .setName("status")
        .setDescription("Filter notices by status")
        .setRequired(false)
        .addChoices(...STATUS_CHOICES),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const status = interaction.options.getString("status") ?? "active";

    await interaction.deferReply();

    const response = await orbitRequest<NoticesResponse>(config, "/notices");
    const now = Date.now();

    const notices = (response.data ?? []).filter((notice) => {
      const start = new Date(text(notice.startTime, "0")).getTime();
      const end = new Date(text(notice.endTime, "0")).getTime();

      switch (status) {
        case "active":
          return Boolean(notice.approved) && !notice.revoked && start <= now && end >= now;
        case "pending":
          return !notice.reviewed;
        case "approved":
          return Boolean(notice.approved);
        case "revoked":
          return Boolean(notice.revoked);
        default:
          return true;
      }
    });

    const embed = baseEmbed(
      "Inactivity notices",
      `Showing **${notices.length}** ${status === "all" ? "" : `${status} `}notice(s).`,
    );

    if (notices.length === 0) {
      embed.addFields({ name: "Nothing here", value: "No notices matched that filter." });
    } else {
      embed.addFields({
        name: "Notices",
        value: truncate(
          notices
            .slice(0, 12)
            .map((notice) => {
              const flags = [
                notice.approved ? "approved" : "not approved",
                notice.reviewed ? "reviewed" : "pending",
                notice.revoked ? "revoked" : null,
              ]
                .filter(Boolean)
                .join(", ");
              return `📝 **${text(notice.username, `User ${notice.userId ?? "?"}`)}** — ${discordTimestamp(notice.endTime, "R")} (${flags})\n   ${truncate(text(notice.reason, "No reason"), 150)}`;
            })
            .join("\n\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
