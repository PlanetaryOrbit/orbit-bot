import { EmbedBuilder } from "discord.js";
import { Colors } from "../base/colors.js";

export function baseEmbed(title: string, description?: string): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(Colors.main).setTitle(truncate(title, 256));

  if (description) embed.setDescription(truncate(description, 4096));
  return embed;
}

export function truncate(value: unknown, max = 1024): string {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}…`;
}

export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function absoluteUrl(baseUrl: string, value: unknown): string | null {
  const raw = text(value, "");
  if (!raw) return null;

  try {
    const url = new URL(raw, baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function discordTimestamp(value: unknown, style: "t" | "T" | "d" | "D" | "f" | "F" | "R" = "f"): string {
  const date = toDate(value);
  if (!date) return "—";
  return `<t:${Math.floor(date.getTime() / 1000)}:${style}>`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";

  const totalMinutes = Math.round(seconds / 60);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || parts.length === 0) parts.push(`${minutes}m`);

  return parts.join(" ");
}

export function formatMinutes(minutes: number): string {
  return formatDuration((Number.isFinite(minutes) ? minutes : 0) * 60);
}

export function formatList(items: string[], empty = "Nothing to show.", max = 25): string {
  const visible = items.slice(0, max).join("\n");
  const extra = items.length > max ? `\n…and ${items.length - max} more` : "";
  return items.length ? truncate(`${visible}${extra}`, 4096) : empty;
}

export function number(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function text(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

export function initials(value: unknown): string {
  const name = text(value, "?");
  return truncate(name, 2).toUpperCase();
}
