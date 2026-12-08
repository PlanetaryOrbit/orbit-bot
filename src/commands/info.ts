import fs from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  SlashCommandBuilder,
  version as djsVersion,
  type Collection,
} from "discord.js";
import { Command } from "../base/classes/command.js";
import { Colors } from "../base/colors.js";
import { Emojis } from "../base/emojis.js";
import { formatDuration, truncate } from "../functions/format.js";
import { getOrbitConfig } from "../functions/orbit.js";
import packageInfo from "../../package.json"

function formatMemory(bytes: number): string {
  const megabytes = bytes / 1024 / 1024;
  return `${megabytes.toFixed(1)} MB`;
}

const BOT_INVITE_PERMISSIONS = 268454944; // View, send, embed, manage server & roles

interface CommandEntry {
  name: string;
}

const contributors = [
  `[@tiagoodevs](https://github.com/tiagoodevs)`,
  `[@brennanpeters](https://github.com/brennanpeters)`
]

export default new Command({
  info: new SlashCommandBuilder()
    .setName("info")
    .setDescription("Get info about this bot"),
  async execute(interaction) {
    await interaction.deferReply();

    const client = interaction.client;
    const commands = (client as typeof client & {
      commands?: Collection<string, CommandEntry>;
    }).commands;

    const commandNames = [...(commands?.values() ?? [])]
      .map((command) => `/${command.name}`)
      .sort();

    const uptime = formatDuration(Math.floor((client.uptime ?? 0) / 1000));

    const inviteUrl = client.user
      ? `https://discord.com/oauth2/authorize?client_id=${client.user.id}&permissions=${BOT_INVITE_PERMISSIONS}&scope=bot%20applications.commands`
      : null;

    const embed = new EmbedBuilder()
      .setColor(Colors.main)
      .setTitle(`Orbit - ${packageInfo.version}`)
      .setDescription(
        "A Discord companion for **Orbit**, the staff management platform for Roblox groups.",
      )
      .addFields(
        {
          name: `${Emojis.robot} Bot Information`,
          value: [
            `**Servers:** ${client.guilds.cache.size}`,
            `**Commands:** ${commandNames.length}`,
            `**Uptime:** ${uptime}`,
          ].join("\n"),
          inline: true,
        },
        {
          name: `${Emojis.rocket} Quick start`,
          value: [
            "`/link` to connect this server to an Orbit workspace",
            "`/workspace` to view the linked workspace",
            "`/sessions` to see upcoming sessions",
            "`/members` to browse workspace members",
          ].join("\n"),
          inline: false,
        },
        {
          name: `${Emojis.heart} Contributors`,
          value: contributors.join("\n"),
          inline: false,
        },
      )
      .setFooter({ text: "Orbit" })
      .setTimestamp();

      const Website = new ButtonBuilder()
      .setLabel("Our Website")
      .setURL("https://planetaryapp.cloud")
      .setStyle(ButtonStyle.Link);

      const Docs = new ButtonBuilder()
      .setLabel("Documentation")
      .setURL("https://docs.planetaryapp.cloud")
      .setStyle(ButtonStyle.Link);

      const Github = new ButtonBuilder()
      .setLabel("Documentation")
      .setURL("https://github.com/PlanetaryOrbit/orbit")
      .setStyle(ButtonStyle.Link);

      const Invite = new ButtonBuilder()
      .setLabel("Invite Me!")
      .setURL(inviteUrl ?? `https://planetaryapp.us`)
      .setStyle(ButtonStyle.Link);

      const actionRow = new ActionRowBuilder<ButtonBuilder>().setComponents(Website, Docs, Github, Invite);

    const avatar = client.user?.displayAvatarURL();
    if (avatar) embed.setThumbnail(avatar);

    await interaction.editReply({ embeds: [embed], components: [actionRow] });
  },
});
