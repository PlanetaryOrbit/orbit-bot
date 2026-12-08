import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import {
  baseEmbed,
  discordTimestamp,
  formatDuration,
  formatMinutes,
  number,
  text,
  truncate,
} from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface ActivitySession {
  id?: string | number;
  active?: boolean;
  startTime?: string;
  endTime?: string | null;
  duration?: number | null;
  messages?: number | null;
}

interface WorkspaceActivityResponse {
  sessions?: Array<ActivitySession & {
    username?: string | null;
    userId?: string | number;
  }>;
  total?: number;
}

interface MemberActivityResponse {
  user?: { username?: string | null; userId?: string | number };
  activity?: {
    sessions?: ActivitySession[];
    totalSessions?: number;
    totalActivityTime?: number;
    averageSessionLength?: number;
  };
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("activity")
    .setDescription("Show recent activity for the workspace or one member")
    .addStringOption((option) =>
      option
        .setName("user_id")
        .setDescription("Only show activity for this Roblox user ID")
        .setRequired(false),
    )
    .addIntegerOption((option) =>
      option
        .setName("days")
        .setDescription("How many days back to look (default 7)")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(90),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const userId = interaction.options.getString("user_id")?.trim();
    const days = interaction.options.getInteger("days") ?? 7;

    if (userId && !/^\d+$/.test(userId)) {
      await interaction.reply({
        content: "The Roblox user ID must be numeric.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();

    const startDate = new Date(Date.now() - days * 86_400_000).toISOString();

    if (userId) {
      const response = await orbitRequest<MemberActivityResponse>(
        config,
        `/member/${encodeURIComponent(userId)}/activity`,
        { query: { startDate, limit: 50 } },
      );

      const activity = response.activity ?? {};
      const sessions = activity.sessions ?? [];
      const completed = sessions.filter((session) => session.endTime);

      const embed = baseEmbed(
        `Activity • ${text(response.user?.username, `User ${userId}`)}`,
        `Last **${days}** day(s).`,
      ).addFields(
        { name: "Total time", value: formatMinutes(number(activity.totalActivityTime)), inline: true },
        { name: "Sessions", value: String(number(activity.totalSessions, sessions.length)), inline: true },
        { name: "Completed Sessions", value: String(completed)},
        {
          name: "Average session",
          value: formatMinutes(number(activity.averageSessionLength)),
          inline: true,
        },
      );

      const recent = sessions.slice(0, 10).map((session) => {
        const state = session.active ? "🟢 active" : session.endTime ? "✅ ended" : "⚪ open";
        const duration = session.duration
          ? formatDuration(session.duration * 60)
          : session.endTime
            ? "—"
            : "ongoing";
        return `• ${state} • ${discordTimestamp(session.startTime, "d")} • ${duration}`;
      });

      embed.addFields({
        name: "Recent sessions",
        value: truncate(recent.join("\n") || "No sessions in that period.", 1024),
      });

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    const response = await orbitRequest<WorkspaceActivityResponse>(config, "/activity", {
      query: { startDate },
    });

    const sessions = response.sessions ?? [];
    const active = sessions.filter((session) => session.active).length;
    const completed = sessions.filter((session) => !session.active && session.endTime);
    const totalSeconds = completed.reduce(
      (total, session) => total + number(session.duration),
      0,
    );

    const embed = baseEmbed(
      "Workspace activity",
      `Last **${days}** day(s) • **${sessions.length}** session(s) returned.`,
    ).addFields(
      { name: "Currently active", value: String(active), inline: true },
      { name: "Completed", value: String(completed.length), inline: true },
      { name: "Tracked time", value: formatDuration(totalSeconds), inline: true },
    );

    const recent = sessions.slice(0, 12).map((session) => {
      const state = session.active ? "🟢" : "✅";
      return `${state} **${text(session.username, `User ${session.userId ?? "?"}`)}** • ${discordTimestamp(session.startTime, "R")} • ${formatDuration(number(session.duration))}`;
    });

    embed.addFields({
      name: "Latest sessions",
      value: truncate(recent.join("\n") || "No sessions in that period.", 1024),
    });

    await interaction.editReply({ embeds: [embed] });
  },
});
