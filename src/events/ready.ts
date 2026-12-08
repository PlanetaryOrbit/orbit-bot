import { Events, type Client } from "discord.js";
import { logger } from "../functions/logger.js";
import { startSessionAnnouncementScheduler } from "../functions/sessionAnnouncements.js";

export default {
  name: Events.ClientReady,
  once: true,
  execute(client: Client) {
    logger.success(`${client.user?.tag ?? "Bot"} is online.`);
    startSessionAnnouncementScheduler(client);
  },
};
