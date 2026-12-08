import { eq } from "drizzle-orm";
import { MessageFlags, type ChatInputCommandInteraction } from "discord.js";
import { db } from "../db/index.js";
import { workspaceLinks } from "../db/schema.js";

export interface OrbitConfig {
  baseUrl: string;
  workspaceId: number;
  apiKey?: string;
}

export const NOT_LINKED_MESSAGE =
  "This server isn't linked to an Orbit workspace yet. Run `/link` first.";

export class OrbitApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly payload: unknown,
  ) {
    super(message);
    this.name = "OrbitApiError";
  }
}

export function normalizeBaseUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/api$/i, "");
}

export async function getOrbitConfig(guildId?: string | null): Promise<OrbitConfig | null> {
  if (guildId) {
    const link = await db
      .select()
      .from(workspaceLinks)
      .where(eq(workspaceLinks.guildId, guildId))
      .get();

    if (link) {
      return {
        baseUrl: link.apiUrl,
        workspaceId: link.workspaceId,
        apiKey: link.apiKey ?? process.env.ORBIT_API_KEY,
      };
    }
  }

  const baseUrl = process.env.ORBIT_BASE_URL ?? process.env.ORBIT_URL;
  const workspaceId = Number(process.env.ORBIT_WORKSPACE_ID);

  if (!baseUrl || !Number.isInteger(workspaceId) || workspaceId <= 0) return null;

  return {
    baseUrl: normalizeBaseUrl(baseUrl),
    workspaceId,
    apiKey: process.env.ORBIT_API_KEY,
  };
}

export async function requireOrbitConfig(
  interaction: ChatInputCommandInteraction,
): Promise<OrbitConfig | null> {
  const config = await getOrbitConfig(interaction.guildId);

  if (!config) {
    await interaction.reply({
      content: NOT_LINKED_MESSAGE,
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  return config;
}

export async function saveWorkspaceLink(
  guildId: string,
  config: OrbitConfig,
  linkedBy: string,
): Promise<void> {
  const now = new Date();

  await db
    .insert(workspaceLinks)
    .values({
      guildId,
      workspaceId: config.workspaceId,
      apiUrl: normalizeBaseUrl(config.baseUrl),
      apiKey: config.apiKey || null,
      linkedBy,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: workspaceLinks.guildId,
      set: {
        workspaceId: config.workspaceId,
        apiUrl: normalizeBaseUrl(config.baseUrl),
        apiKey: config.apiKey || null,
        linkedBy,
        updatedAt: now,
      },
    });
}

export async function removeWorkspaceLink(guildId: string): Promise<number> {
  const result = await db
    .delete(workspaceLinks)
    .where(eq(workspaceLinks.guildId, guildId))
    .returning({ guildId: workspaceLinks.guildId });

  return result.length;
}

type QueryValue = string | number | boolean | null | undefined;

export interface OrbitRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Record<string, QueryValue>;
  body?: unknown;
}

export async function orbitRequest<T>(
  config: OrbitConfig,
  path: string,
  options: OrbitRequestOptions = {},
): Promise<T> {
  const suffix = !path || path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  const url = new URL(
    `${normalizeBaseUrl(config.baseUrl)}/api/public/v1/workspace/${config.workspaceId}${suffix}`,
  );

  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new OrbitApiError(
      `Could not reach Orbit at ${url.host}: ${error instanceof Error ? error.message : error}`,
      0,
      null,
    );
  }

  const text = await response.text();
  let payload: unknown = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: unknown }).error)
        : `Orbit returned HTTP ${response.status}`;

    throw new OrbitApiError(message, response.status, payload);
  }

  return payload as T;
}
