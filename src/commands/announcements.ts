import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildBasedChannel,
} from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed } from "../functions/format.js";
import {
  disableAnnouncementSettings,
  getStoredAnnouncementSettings,
  saveAnnouncementSettings,
} from "../functions/sessionAnnouncements.js";

export default new Command({
  info: new SlashCommandBuilder()
    .setName("announcements")
    .setDescription("Configure automatic session announcements")
    .addSubcommand((subcommand) =>
      subcommand
        .setName("set")
        .setDescription("Set the channel where sessions should be announced")
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("The announcements channel")
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        )
        .addRoleOption((option) =>
          option
            .setName("role")
            .setDescription("Optional role to ping when a session is about to start")
            .setRequired(false),
        )
        .addIntegerOption((option) =>
          option
            .setName("reminder")
            .setDescription("Minutes before the start time to send the reminder (default 15)")
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(120),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("disable").setDescription("Stop sending automatic session announcements"),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("status").setDescription("Show the current announcement configuration"),
    ),
  requiredPermissions: ["ManageGuild"],
  async execute(interaction) {
    if (!interaction.guildId) {
      await interaction.reply({
        content: "Use this command in a server.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "set") {
      const channel = interaction.options.getChannel("channel", true) as GuildBasedChannel;
      const role = interaction.options.getRole("role");
      const reminder = interaction.options.getInteger("reminder") ?? 15;

      if (!channel.isTextBased() || !channel.isSendable()) {
        await interaction.reply({
          content: "That channel cannot receive messages. Pick a normal text or announcement channel.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      await saveAnnouncementSettings(interaction.guildId, {
        channelId: channel.id,
        roleId: role?.id ?? null,
        reminderMinutes: reminder,
      });

      const embed = baseEmbed(
        "Session announcements enabled",
        `Upcoming sessions from the linked Orbit workspace will be announced in <#${channel.id}>.`,
      ).addFields(
        { name: "Channel", value: `<#${channel.id}>`, inline: true },
        { name: "Reminder", value: `${reminder} minute(s) before start`, inline: true },
        { name: "Ping role", value: role ? `<@&${role.id}>` : "None", inline: true },
      );

      if (interaction.guild) {
        const permissions = interaction.guild.members.me
          ? channel.permissionsFor(interaction.guild.members.me)
          : null;
        const missing: string[] = [];

        if (!permissions?.has(PermissionFlagsBits.ViewChannel)) missing.push("View Channel");
        if (!permissions?.has(PermissionFlagsBits.SendMessages)) missing.push("Send Messages");
        if (!permissions?.has(PermissionFlagsBits.EmbedLinks)) missing.push("Embed Links");
        if (role && !permissions?.has(PermissionFlagsBits.MentionEveryone)) {
          missing.push("Mention @everyone, @here, and All Roles (needed for the reminder ping)");
        }

        if (missing.length) {
          embed.addFields({
            name: "Missing permissions",
            value: missing.map((permission) => `• ${permission}`).join("\n"),
          });
        }
      }

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return;
    }

    if (subcommand === "disable") {
      const disabled = await disableAnnouncementSettings(interaction.guildId);

      await interaction.reply({
        content: disabled
          ? "Automatic session announcements have been disabled."
          : "Automatic session announcements were not configured on this server.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const settings = await getStoredAnnouncementSettings(interaction.guildId);
    const embed = baseEmbed("Session announcement settings");

    if (!settings) {
      embed.setDescription(
        "Not configured. Use `/announcements set channel:#channel` to enable automatic session announcements.",
      );
    } else {
      embed
        .setDescription(settings.enabled ? "Automatic session announcements are **enabled**." : "Automatic session announcements are **disabled**.")
        .addFields(
          { name: "Channel", value: `<#${settings.channelId}>`, inline: true },
          { name: "Reminder", value: `${settings.reminderMinutes} minute(s) before start`, inline: true },
          {
            name: "Ping role",
            value: settings.roleId ? `<@&${settings.roleId}>` : "None",
            inline: true,
          },
        );
    }

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
});
