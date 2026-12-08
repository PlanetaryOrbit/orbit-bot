import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, discordTimestamp, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface WallPost {
  id?: number;
  content?: string;
  createdAt?: string;
  author?: { username?: string | null } | null;
}

interface WallResponse {
  posts?: WallPost[];
  total?: number;
  post?: WallPost;
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("wall")
    .setDescription("Read the workspace wall, or post to it")
    .addIntegerOption((option) =>
      option
        .setName("limit")
        .setDescription("How many posts to show (default 10)")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(25),
    )
    .addStringOption((option) =>
      option
        .setName("post")
        .setDescription("Text to post to the workspace wall")
        .setRequired(false)
        .setMaxLength(2000),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const limit = interaction.options.getInteger("limit") ?? 10;
    const content = interaction.options.getString("post")?.trim();

    if (content) {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
        await interaction.reply({
          content: "You need the **Manage Server** permission to post to the wall.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      await interaction.deferReply();
      const response = await orbitRequest<WallResponse>(config, "/wall", {
        method: "POST",
        body: { content },
      });

      const embed = baseEmbed("Posted to the wall", truncate(response.post?.content ?? content, 2000))
        .addFields({
          name: "Author",
          value: text(response.post?.author?.username, interaction.user.username),
          inline: true,
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    await interaction.deferReply();
    const response = await orbitRequest<WallResponse>(config, "/wall", { query: { limit } });
    const posts = response.posts ?? [];

    const embed = baseEmbed("Workspace wall", `Showing the latest **${posts.length}** post(s).`);

    if (posts.length === 0) {
      embed.addFields({ name: "No posts", value: "The wall is empty." });
    } else {
      embed.addFields({
        name: "Latest posts",
        value: truncate(
          posts
            .map(
              (post) =>
                `💬 **${text(post.author?.username, "Unknown")}** — ${discordTimestamp(post.createdAt, "R")}\n${truncate(text(post.content, ""), 240)}`,
            )
            .join("\n\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
