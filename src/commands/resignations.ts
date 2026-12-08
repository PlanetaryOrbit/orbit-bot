import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, toDate, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Resignation {
  id?: string;
  username?: string | null;
  userId?: string | number;
  lastWorkingDay?: string;
  reason?: string;
  approved?: boolean | null;
  reviewed?: boolean | null;
  reviewComment?: string | null;
  reviewerName?: string | null;
}

interface ResignationsResponse {
  data?: Resignation[];
}

const STATUS_CHOICES = [
  { name: "Pending", value: "pending" },
  { name: "Approved", value: "approved" },
  { name: "Rejected", value: "rejected" },
  { name: "All", value: "all" },
] as const;

export default new Command({
  info: new SlashCommandBuilder()
    .setName("resignations")
    .setDescription("List staff resignations in the linked Orbit workspace")
    .addStringOption((option) =>
      option
        .setName("status")
        .setDescription("Filter resignations by status")
        .setRequired(false)
        .addChoices(...STATUS_CHOICES),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const status = interaction.options.getString("status") ?? "pending";

    await interaction.deferReply();

    const response = await orbitRequest<ResignationsResponse>(config, "/resignations");

    const resignations = (response.data ?? []).filter((resignation) => {
      switch (status) {
        case "pending":
          return !resignation.reviewed;
        case "approved":
          return Boolean(resignation.reviewed) && Boolean(resignation.approved);
        case "rejected":
          return Boolean(resignation.reviewed) && !resignation.approved;
        default:
          return true;
      }
    });

    const embed = baseEmbed(
      "Staff resignations",
      `Showing **${resignations.length}** ${status === "all" ? "" : `${status} `}resignation(s).`,
    );

    if (resignations.length === 0) {
      embed.addFields({ name: "Nothing here", value: "No resignations matched that filter." });
    } else {
      embed.addFields({
        name: "Resignations",
        value: truncate(
          resignations
            .slice(0, 12)
            .map((resignation) => {
              const workingDay = toDate(resignation.lastWorkingDay);
              const when = workingDay ? `last day ${workingDay.toISOString().slice(0, 10)}` : "no last day";
              const reviewed = resignation.reviewed
                ? ` • ${resignation.approved ? "approved" : "rejected"}`
                : " • pending";
              return `📤 **${text(resignation.username, `User ${resignation.userId ?? "?"}`)}** — ${when}${reviewed}\n   ${truncate(text(resignation.reason, "No reason"), 150)}`;
            })
            .join("\n\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
