import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, discordTimestamp, number, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Session {
  id?: string;
  name?: string | null;
  date?: string;
  startedAt?: string | null;
  ended?: boolean;
  cancelled?: boolean;
  status?: string;
  type?: {
    name?: string | null;
    category?: string | null;
    slots?: number | null;
  } | null;
  host?: { username?: string | null } | null;
  participants?: Array<{ username?: string | null }>;
}

interface SessionsResponse {
  sessions?: Session[];
  pagination?: { total?: number; page?: number; pageSize?: number; totalPages?: number };
}

const STATUS_CHOICES = [
  { name: "Scheduled", value: "scheduled" },
  { name: "In progress", value: "in-progress" },
  { name: "Ended", value: "ended" },
  { name: "Missed", value: "missed" },
] as const;

const CATEGORY_CHOICES = [
  { name: "Shift", value: "shift" },
  { name: "Training", value: "training" },
  { name: "Event", value: "event" },
  { name: "Other", value: "other" },
] as const;

export default new Command({
  info: new SlashCommandBuilder()
    .setName("sessions")
    .setDescription("List upcoming sessions in the linked Orbit workspace")
    .addIntegerOption((option) =>
      option
        .setName("hours")
        .setDescription("How many hours ahead to look (default 24)")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(720),
    )
    .addStringOption((option) =>
      option
        .setName("status")
        .setDescription("Filter by session status")
        .setRequired(false)
        .addChoices(...STATUS_CHOICES),
    )
    .addStringOption((option) =>
      option
        .setName("category")
        .setDescription("Filter by session category")
        .setRequired(false)
        .addChoices(...CATEGORY_CHOICES),
    )
    .addIntegerOption((option) =>
      option
        .setName("limit")
        .setDescription("Maximum number of sessions to show (default 10)")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(25),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const hours = interaction.options.getInteger("hours") ?? 24;
    const status = interaction.options.getString("status") ?? undefined;
    const category = interaction.options.getString("category") ?? undefined;
    const limit = interaction.options.getInteger("limit") ?? 10;

    await interaction.deferReply();

    const response = await orbitRequest<SessionsResponse>(config, "/sessions/upcoming", {
      query: { hoursAhead: hours, status, category, limit },
    });

    const sessions = (response.sessions ?? []).slice(0, limit);
    const embed = baseEmbed(
      "Upcoming sessions",
      `Next **${hours}** hour(s)${category ? ` • ${category}` : ""}${status ? ` • ${status}` : ""}.`,
    );

    if (sessions.length === 0) {
      embed.addFields({ name: "No sessions", value: "Nothing is scheduled in this window." });
    } else {
      embed.addFields({
        name: `${sessions.length} session(s)`,
        value: truncate(
          sessions
            .map((session) => {
              const name = text(session.name || session.type?.name, "Session");
              const host = session.host?.username ? ` • host **${session.host.username}**` : "";
              const participants = number(session.participants?.length);
              const statusLabel = session.cancelled ? "cancelled" : text(session.status, "scheduled");
              return [
                `**${name}** — ${discordTimestamp(session.date, "f")} (${discordTimestamp(session.date, "R")})`,
                `   ${text(session.type?.name, "General")} • ${statusLabel} • ${participants} participant(s)${host}`,
              ].join("\n");
            })
            .join("\n\n"),
          1024,
        ),
      });
    }

    if (response.pagination?.total !== undefined) {
      embed.setFooter({ text: `${response.pagination.total} session(s) total in this window` });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
