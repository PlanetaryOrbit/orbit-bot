import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  Colors,
  EmbedBuilder,
  type Client,
  type Guild,
  type TextChannel,
} from "discord.js";
import { db } from "../db/index.js";
import {
  sessionAnnouncements,
  sessionAnnouncementSettings,
  type SessionAnnouncementSettings,
} from "../db/schema.js";
import { Colors as BotColors } from "../base/colors.js";
import { discordTimestamp, number, text, toDate, truncate } from "./format.js";
import { logger } from "./logger.js";
import { getOrbitConfig, orbitRequest, type OrbitConfig } from "./orbit.js";

const DEFAULT_DURATION_MS = 60 * 60 * 1000;
const DEFAULT_REMINDER_MINUTES = 15;
const MAX_PAGES = 10;
const PAGE_SIZE = 100;

export type SessionState = "scheduled" | "joinable" | "in-progress" | "ended" | "cancelled";

export interface OrbitSessionSlot {
  id?: string;
  name?: string | null;
  slots?: number | null;
}

export interface OrbitSessionType {
  id?: string;
  name?: string | null;
  description?: string | null;
  category?: string | null;
  gameId?: number | string | null;
  slots?: number | OrbitSessionSlot[] | null;
}

export interface OrbitSessionHost {
  userId?: number | string | null;
  username?: string | null;
  thumbnail?: string | null;
}

export interface OrbitSessionParticipant {
  userId?: number | string | null;
  username?: string | null;
  slot?: number | null;
  role?: string | null;
  thumbnail?: string | null;
}

export interface OrbitSession {
  id?: string;
  name?: string | null;
  date?: string | null;
  startedAt?: string | null;
  ended?: string | boolean | null;
  endedAt?: string | null;
  cancelled?: boolean;
  cancellationReason?: string | null;
  status?: string | null;
  type?: OrbitSessionType | null;
  host?: OrbitSessionHost | null;
  participants?: OrbitSessionParticipant[];
}

interface SessionsResponse {
  success?: boolean;
  sessions?: OrbitSession[];
  pagination?: {
    total?: number;
    page?: number;
    pageSize?: number;
    totalPages?: number;
  };
}

interface SessionTiming {
  state: SessionState;
  start: Date | null;
  end: Date | null;
}

function resolveSessionTiming(
  session: OrbitSession,
  reminderMinutes: number,
): SessionTiming {
  const start = toDate(session.date) ?? toDate(session.startedAt);
  const explicitEnd = toDate(session.endedAt) ?? (typeof session.ended === "string" ? toDate(session.ended) : null);
  const end = explicitEnd ?? (start ? new Date(start.getTime() + DEFAULT_DURATION_MS) : null);
  const now = Date.now();
  const rawStatus = (session.status ?? "").toLowerCase();

  if (session.cancelled || rawStatus === "cancelled") {
    return { state: "cancelled", start, end };
  }

  if (rawStatus === "ended" || session.ended === true || (end && now >= end.getTime())) {
    return { state: "ended", start, end };
  }

  if (rawStatus === "in_progress" || rawStatus === "in-progress" || session.startedAt) {
    return { state: "in-progress", start, end };
  }

  if (start) {
    const startMs = start.getTime();
    if (now >= startMs) return { state: "in-progress", start, end };
    if (now >= startMs - reminderMinutes * 60_000) return { state: "joinable", start, end };
  }

  return { state: "scheduled", start, end };
}

function totalSlots(type: OrbitSessionType | null | undefined): number | null {
  const slots = type?.slots;
  if (typeof slots === "number" && Number.isFinite(slots)) return slots;
  if (!Array.isArray(slots)) return null;

  return slots.reduce((total, slot) => total + number(slot.slots), 0);
}

function robloxUserUrl(userId: number | string | null | undefined): string | null {
  if (userId === null || userId === undefined || userId === "") return null;
  return `https://www.roblox.com/users/${userId}/profile`;
}

function formatHost(host: OrbitSessionHost | null | undefined): string {
  const username = text(host?.username, "");
  if (!username) return "Not assigned";

  const url = robloxUserUrl(host?.userId);
  return url ? `[@${username}](${url})` : `@${username}`;
}

function gameUrl(type: OrbitSessionType | null | undefined): string | null {
  if (type?.gameId === null || type?.gameId === undefined || type?.gameId === "") return null;
  return `https://www.roblox.com/games/${type.gameId}`;
}

function statusLine(state: SessionState): string {
  switch (state) {
    case "cancelled":
      return "This session has been **cancelled**.";
    case "ended":
      return "This session has **ended**. Thanks to everyone who came out!";
    case "in-progress":
      return "This session is **happening right now**. Hop in!";
    case "joinable":
      return "This session is about to start — you can join now to get settled in.";
    default:
      return "A session has been scheduled.";
  }
}

function buildSessionEmbed(session: OrbitSession, timing: SessionTiming): EmbedBuilder {
  const typeName = text(session.type?.name, "Session");
  const category = text(session.type?.category, "session");
  const participants = session.participants?.length ?? 0;
  const slots = totalSlots(session.type);
  const start = timing.start;
  const game = gameUrl(session.type);

  const embed = new EmbedBuilder()
    .setColor(timing.state === "cancelled" ? Colors.Red : BotColors.main)
    .setTitle(truncate(session.name || typeName, 256))
    .setDescription(
      `${statusLine(timing.state)}${session.cancellationReason ? `\n**Reason:** ${truncate(session.cancellationReason, 500)}` : ""}`,
    )
    .addFields(
      { name: "Type", value: `${truncate(typeName, 100)} (${truncate(category, 100)})`, inline: true },
      { name: "Status", value: timing.state, inline: true },
      {
        name: "Start",
        value: start
          ? `${discordTimestamp(start, "F")}\n${discordTimestamp(start, "R")}`
          : "Not scheduled",
        inline: true,
      },
      { name: "Host", value: truncate(formatHost(session.host), 1024), inline: true },
      {
        name: "Participants",
        value: slots !== null ? `${participants}/${slots}` : String(participants),
        inline: true,
      },
    )
    .setFooter({ text: `Session ID: ${text(session.id, "unknown")}` })
    .setTimestamp();

  const description = text(session.type?.description, "");
  if (description) embed.addFields({ name: "About", value: truncate(description, 1024) });

  if (game) embed.addFields({ name: "Game", value: game, inline: false });

  return embed;
}

function buildFingerprint(session: OrbitSession, timing: SessionTiming): string {
  const participants = (session.participants ?? [])
    .map((participant) =>
      [participant.userId, participant.username, participant.slot, participant.role].join(":"),
    )
    .sort()
    .join("|");

  return createHash("sha256")
    .update(
      JSON.stringify({
        name: session.name,
        date: session.date,
        startedAt: session.startedAt,
        ended: session.ended,
        endedAt: session.endedAt,
        cancelled: session.cancelled,
        cancellationReason: session.cancellationReason,
        state: timing.state,
        type: session.type,
        host: session.host,
        participants,
      }),
    )
    .digest("hex");
}

function isReminderDue(timing: SessionTiming): boolean {
  return timing.state === "joinable" || timing.state === "in-progress";
}

async function fetchTextChannel(guild: Guild, channelId: string): Promise<TextChannel | null> {
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased()) return null;
  return channel as TextChannel;
}

async function fetchUpcomingSessions(config: OrbitConfig): Promise<OrbitSession[]> {

  const sessions: OrbitSession[] = [];
  let page = 1;

  while (page <= MAX_PAGES) {
    const response = await orbitRequest<SessionsResponse>(config, "/sessions/upcoming", {
      query: { page, limit: PAGE_SIZE },
    });

    const batch = response.sessions ?? [];
    sessions.push(...batch);

    const totalPages = response.pagination?.totalPages;
    if (batch.length === 0) break;
    if (typeof totalPages === "number" && page >= totalPages) break;
    if (typeof totalPages !== "number" && batch.length < PAGE_SIZE) break;

    page += 1;
  }

  return sessions;
}

export async function getStoredAnnouncementSettings(
  guildId: string,
): Promise<SessionAnnouncementSettings | null> {
  const row = await db
    .select()
    .from(sessionAnnouncementSettings)
    .where(eq(sessionAnnouncementSettings.guildId, guildId))
    .get();

  return row ?? null;
}

export async function getEffectiveAnnouncementSettings(
  guildId: string,
): Promise<SessionAnnouncementSettings | null> {
  const stored = await getStoredAnnouncementSettings(guildId);
  if (stored) return stored.enabled ? stored : null;

  const channelId = process.env.SESSION_ANNOUNCEMENTS_CHANNEL_ID?.trim();
  const configuredGuild = process.env.GUILD_ID?.trim();

  if (!channelId) return null;
  if (configuredGuild && configuredGuild !== guildId) return null;

  const now = new Date();
  return {
    guildId,
    channelId,
    roleId: process.env.SESSION_ANNOUNCEMENTS_ROLE_ID?.trim() || null,
    enabled: true,
    reminderMinutes: DEFAULT_REMINDER_MINUTES,
    createdAt: now,
    updatedAt: now,
  };
}

export async function saveAnnouncementSettings(
  guildId: string,
  settings: { channelId: string; roleId: string | null; reminderMinutes: number },
): Promise<void> {
  const now = new Date();

  await db
    .insert(sessionAnnouncementSettings)
    .values({
      guildId,
      channelId: settings.channelId,
      roleId: settings.roleId,
      enabled: true,
      reminderMinutes: settings.reminderMinutes,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: sessionAnnouncementSettings.guildId,
      set: {
        channelId: settings.channelId,
        roleId: settings.roleId,
        enabled: true,
        reminderMinutes: settings.reminderMinutes,
        updatedAt: now,
      },
    });
}

export async function disableAnnouncementSettings(guildId: string): Promise<boolean> {
  const existing = await getStoredAnnouncementSettings(guildId);
  if (!existing) return false;

  await db
    .update(sessionAnnouncementSettings)
    .set({ enabled: false, updatedAt: new Date() })
    .where(eq(sessionAnnouncementSettings.guildId, guildId));

  return true;
}

async function deleteAnnouncementMessage(
  guild: Guild,
  channelId: string,
  messageId: string,
): Promise<void> {
  const channel = await fetchTextChannel(guild, channelId);
  if (!channel) return;

  const message = await channel.messages.fetch(messageId).catch(() => null);
  if (message) {
    await message.delete().catch((error) => {
      logger.debug(`[announcements] Could not delete message ${messageId}: ${String(error)}`);
    });
  }
}

async function syncSessionAnnouncement(
  guild: Guild,
  settings: SessionAnnouncementSettings,
  session: OrbitSession,
): Promise<void> {
  const sessionId = text(session.id, "");
  if (!sessionId) return;

  const timing = resolveSessionTiming(session, settings.reminderMinutes);
  const existing = await db
    .select()
    .from(sessionAnnouncements)
    .where(
      and(
        eq(sessionAnnouncements.guildId, guild.id),
        eq(sessionAnnouncements.sessionId, sessionId),
      ),
    )
    .get();

  if (!existing && (timing.state === "ended" || timing.state === "cancelled")) {
    return;
  }

  const fingerprint = buildFingerprint(session, timing);
  const reminderDue = isReminderDue(timing);
  const needsReminder = reminderDue && !existing?.remindedAt;
  const reminderContent = needsReminder && settings.roleId ? `<@&${settings.roleId}>` : undefined;
  const payload: { embeds: EmbedBuilder[]; content?: string } = {
    embeds: [buildSessionEmbed(session, timing)],
  };
  if (reminderContent) payload.content = reminderContent;

  const channel = await fetchTextChannel(guild, settings.channelId);
  if (!channel) {
    logger.warn(
      `[announcements] Channel ${settings.channelId} for guild ${guild.id} is missing or not text-based`,
    );
    return;
  }

  if (!existing) {
    const sent = await channel.send(payload);
    await db.insert(sessionAnnouncements).values({
      guildId: guild.id,
      sessionId,
      channelId: settings.channelId,
      messageId: sent.id,
      status: timing.state,
      fingerprint,
      remindedAt: needsReminder ? new Date() : null,
    });
    logger.info(
      `[announcements] Posted session ${sessionId} in ${guild.name} (#${channel.name})`,
    );
    return;
  }

  const updateRow = async (messageId: string, channelId = existing.channelId): Promise<void> => {
    await db
      .update(sessionAnnouncements)
      .set({
        channelId,
        messageId,
        status: timing.state,
        fingerprint,
        remindedAt: needsReminder ? new Date() : existing.remindedAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sessionAnnouncements.guildId, guild.id),
          eq(sessionAnnouncements.sessionId, sessionId),
        ),
      );
  };

  if (existing.channelId !== settings.channelId) {
    const sent = await channel.send(payload);
    await deleteAnnouncementMessage(guild, existing.channelId, existing.messageId);
    await updateRow(sent.id, settings.channelId);
    logger.info(`[announcements] Moved session ${sessionId} to channel ${settings.channelId}`);
    return;
  }

  const message = await channel.messages.fetch(existing.messageId).catch(() => null);
  if (!message) {
    const sent = await channel.send(payload);
    await updateRow(sent.id);
    logger.info(`[announcements] Reposted missing announcement for session ${sessionId}`);
    return;
  }

  if (existing.fingerprint === fingerprint && !needsReminder && existing.status === timing.state) {
    return;
  }

  await message.edit(payload);
  await updateRow(message.id);

  if (needsReminder) {
    logger.info(`[announcements] Sent start reminder for session ${sessionId}`);
  } else {
    logger.debug(`[announcements] Updated announcement for session ${sessionId}`);
  }
}

async function removeMissingAnnouncements(
  guild: Guild,
  seenSessionIds: Set<string>,
): Promise<void> {
  const rows = await db
    .select()
    .from(sessionAnnouncements)
    .where(eq(sessionAnnouncements.guildId, guild.id));

  for (const row of rows) {
    if (seenSessionIds.has(row.sessionId)) continue;

    await deleteAnnouncementMessage(guild, row.channelId, row.messageId);
    await db
      .delete(sessionAnnouncements)
      .where(
        and(
          eq(sessionAnnouncements.guildId, guild.id),
          eq(sessionAnnouncements.sessionId, row.sessionId),
        ),
      );
    logger.debug(`[announcements] Removed announcement for finished session ${row.sessionId}`);
  }
}

export async function runAnnouncementTick(client: Client): Promise<void> {
  for (const guild of client.guilds.cache.values()) {
    const settings = await getEffectiveAnnouncementSettings(guild.id);
    if (!settings) continue;

    const config = await getOrbitConfig(guild.id);
    if (!config) {
      logger.debug(`[announcements] Guild ${guild.id} has no Orbit workspace linked`);
      continue;
    }

    let sessions: OrbitSession[];
    try {
      sessions = await fetchUpcomingSessions(config);
    } catch (error) {
      logger.error(`[announcements] Could not fetch sessions for guild ${guild.id}`, error);
      continue;
    }

    const seenSessionIds = new Set<string>();

    for (const session of sessions) {
      const sessionId = text(session.id, "");
      if (!sessionId) continue;
      seenSessionIds.add(sessionId);

      try {
        await syncSessionAnnouncement(guild, settings, session);
      } catch (error) {
        logger.error(`[announcements] Failed to sync session ${sessionId}`, error);
      }
    }

    try {
      await removeMissingAnnouncements(guild, seenSessionIds);
    } catch (error) {
      logger.error(`[announcements] Failed to reconcile sessions for guild ${guild.id}`, error);
    }
  }
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let tickRunning = false;

export function startSessionAnnouncementScheduler(client: Client): void {
  if (schedulerTimer) return;

  const configuredInterval = Number(process.env.SESSION_ANNOUNCEMENTS_INTERVAL_MINUTES);
  const intervalMinutes =
    Number.isFinite(configuredInterval) && configuredInterval > 0 ? configuredInterval : 3;

  const tick = async (): Promise<void> => {
    if (tickRunning) return;
    tickRunning = true;

    try {
      await runAnnouncementTick(client);
    } catch (error) {
      logger.error("[announcements] Announcement tick failed", error);
    } finally {
      tickRunning = false;
    }
  };

  void tick();
  schedulerTimer = setInterval(() => void tick(), intervalMinutes * 60_000);
  (schedulerTimer as { unref?: () => void }).unref?.();

  logger.info(`[announcements] Session announcement scheduler started (every ${intervalMinutes} min)`);
}
