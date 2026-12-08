import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import {
  absoluteUrl,
  baseEmbed,
  discordTimestamp,
  text,
  truncate,
} from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface MemberResponse {
  data?: {
    userid?: string | number;
    username?: string | null;
    picture?: string | null;
    discordId?: string | null;
    timezone?: string | null;
    birthdayDay?: number | null;
    birthdayMonth?: number | null;
    isAdmin?: boolean | null;
    user?: {
      userid?: string | number;
      username?: string | null;
      picture?: string | null;
    } | null;
    lineManager?: { userid?: string | number; username?: string | null } | null;
    rank?: { roleName?: string; roleId?: string | number } | null;
    notice?: {
      reason?: string;
      startTime?: string;
      endTime?: string;
    } | null;
  };
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("member")
    .setDescription("Show details for a member of the linked Orbit workspace")
    .addStringOption((option) =>
      option
        .setName("user_id")
        .setDescription("The member's Roblox user ID")
        .setRequired(true),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const userId = interaction.options.getString("user_id", true).trim();
    if (!/^\d+$/.test(userId)) {
      await interaction.reply({
        content: "The Roblox user ID must be numeric.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();

    const response = await orbitRequest<MemberResponse>(config, `/member/${encodeURIComponent(userId)}`);
    const member = response.data;

    if (!member) {
      await interaction.editReply("Orbit did not return any data for that member.");
      return;
    }

    const username =
      member.user?.username ||
      member.username ||
      `User ${member.user?.userid ?? member.userid ?? userId}`;

    const embed = baseEmbed(text(username))
      .addFields(
        { name: "Roblox ID", value: text(member.user?.userid ?? member.userid ?? userId), inline: true },
        { name: "Rank", value: text(member.rank?.roleName, "Unknown"), inline: true },
        { name: "Admin", value: member.isAdmin ? "Yes" : "No", inline: true },
        { name: "Discord ID", value: text(member.discordId, "Not linked"), inline: true },
        { name: "Timezone", value: text(member.timezone, "Not set"), inline: true },
      );

    const birthday =
      member.birthdayDay && member.birthdayMonth
        ? `${member.birthdayMonth}/${member.birthdayDay}`
        : "Not set";
    embed.addFields({ name: "Birthday", value: birthday, inline: true });

    if (member.lineManager) {
      embed.addFields({
        name: "Line manager",
        value: text(member.lineManager.username ?? member.lineManager.userid),
        inline: true,
      });
    }

    if (member.notice) {
      embed.addFields({
        name: "Active inactivity notice",
        value: truncate(
          `${member.notice.reason ?? "No reason"}\nEnds ${discordTimestamp(member.notice.endTime, "R")}`,
          1024,
        ),
      });
    }

    const picture = absoluteUrl(config.baseUrl, member.user?.picture ?? member.picture);
    if (picture) embed.setThumbnail(picture);

    await interaction.editReply({ embeds: [embed] });
  },
});
