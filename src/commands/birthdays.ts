import { SlashCommandBuilder } from "discord.js";
import { Command } from "../base/classes/command.js";
import { baseEmbed, text, truncate } from "../functions/format.js";
import { orbitRequest, requireOrbitConfig } from "../functions/orbit.js";

interface Birthday {
  userId?: string | number;
  username?: string;
  birthdayDay?: number;
  birthdayMonth?: number;
  daysAway?: number;
  nextBirthday?: string;
}

interface BirthdaysResponse {
  birthdays?: Birthday[];
  total?: number;
  filterDays?: number;
}

export default new Command({
  info: new SlashCommandBuilder()
    .setName("birthdays")
    .setDescription("Show upcoming member birthdays")
    .addIntegerOption((option) =>
      option
        .setName("days")
        .setDescription("How many days ahead to look (default 7, max 14)")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(14),
    ),
  async execute(interaction) {
    const config = await requireOrbitConfig(interaction);
    if (!config) return;

    const days = interaction.options.getInteger("days") ?? 7;

    await interaction.deferReply();

    const response = await orbitRequest<BirthdaysResponse>(config, "/birthdays", {
      query: { days },
    });

    const birthdays = response.birthdays ?? [];
    const embed = baseEmbed(
      "Upcoming birthdays",
      `Next **${response.filterDays ?? days}** day(s).`,
    );

    if (birthdays.length === 0) {
      embed.addFields({ name: "No birthdays", value: "Nobody has a birthday in this window." });
    } else {
      embed.addFields({
        name: `${birthdays.length} birthday(s)`,
        value: truncate(
          birthdays
            .map((birthday) => {
              const when = birthday.daysAway === 0 ? "today" : `in ${birthday.daysAway} day(s)`;
              return `🎂 **${text(birthday.username, `User ${birthday.userId ?? "?"}`)}** — ${birthday.nextBirthday ?? "?"} (${when})`;
            })
            .join("\n"),
          1024,
        ),
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },
});
