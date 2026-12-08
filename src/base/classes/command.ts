import {
  ChatInputCommandInteraction,
  Colors,
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type InteractionReplyOptions,
  type SlashCommandOptionsOnlyBuilder,
  type SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';
import { logger } from '../../functions/logger.js';
import { OrbitApiError } from '../../functions/orbit.js';

type DiscordSlashCommandBuilder =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | Omit<SlashCommandBuilder, 'addSubcommand' | 'addSubcommandGroup'>
  | SlashCommandSubcommandsOnlyBuilder;

interface CommandOptions {
  info: DiscordSlashCommandBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
  requiredPermissions?: (keyof typeof PermissionFlagsBits)[];
  cooldown?: number;
}

export class Command {
  data: DiscordSlashCommandBuilder;
  execute: (interaction: ChatInputCommandInteraction) => Promise<void>;
  requiredPermissions: (keyof typeof PermissionFlagsBits)[];
  cooldown: number;
  private readonly _cooldowns: Map<string, number>;

  constructor({ info, execute, requiredPermissions = [], cooldown = 5}: CommandOptions) {
    this.data = info;
    this.execute = execute;
    this.requiredPermissions = requiredPermissions;
    this.cooldown = cooldown;
    this._cooldowns = new Map();
  }

  get name(): string {
    return this.data.name;
  }

  async run(interaction: ChatInputCommandInteraction, ownerId?: string): Promise<void> {
    if (!await this.validateCommand(interaction, ownerId)) {
      return;
    }

    if (!await this.applyCooldown(interaction)) return;
    
    try {
      await this.execute(interaction);
    } catch (err) {
      logger.error(`[Command: ${this.name}]`, err);
      const content =
        err instanceof OrbitApiError
          ? `Orbit API error: ${err.message}`
          : 'Something went wrong.';
      const msg: InteractionReplyOptions = {
        content,
        flags: MessageFlags.Ephemeral,
      };
      if (interaction.deferred && !interaction.replied) {
        await interaction.editReply({ content });
      } else if (interaction.replied) {
        await interaction.followUp(msg);
      } else {
        await interaction.reply(msg);
      }
    }
  }

  private async validateCommand(interaction: ChatInputCommandInteraction, ownerId?: string): Promise<boolean> {
    if (!await this.validatePermissions(interaction)) {
      return false;
    }

    return true;
  }

  private async validatePermissions(interaction: ChatInputCommandInteraction): Promise<boolean> {
    if (!this.requiredPermissions.length || !interaction.guild) {
      return true;
    }

    const missing = this.requiredPermissions.filter(
      p => !interaction.memberPermissions?.has(PermissionFlagsBits[p])
    );
    
    if (missing.length) {
      await interaction.reply({
        content: `You're lacking of the necessary permissions: \`${missing.join(', ')}\``,
        flags: MessageFlags.Ephemeral,
      });
      return false;
    }
    
    return true;
  }

  private async applyCooldown(interaction: ChatInputCommandInteraction): Promise<boolean> {
    if (this.cooldown <= 0) {
      return true;
    }

    const now = Date.now();
    const expiry = this._cooldowns.get(interaction.user.id);
    
    if (expiry && now < expiry) {
      const unixExpiry = Math.floor(expiry / 1000);
      await interaction.reply({
        content: `You've been put on cooldown. You can use \`/${this.name}\` again <t:${unixExpiry}:R>.`,
        flags: MessageFlags.Ephemeral,
      });
      return false;
    }
    
    this._cooldowns.set(interaction.user.id, now + this.cooldown * 1000);
    setTimeout(() => this._cooldowns.delete(interaction.user.id), this.cooldown * 1000);
    return true;
  }
}