import { db } from "sdk";
import { eq, sql } from "sdk/db";
import { chatSettings } from "schema";
import { normalizeSettings } from "lib/settings";

export async function loadSettings(chat) {
  const row = await db.select()
    .from(chatSettings)
    .where(eq(chatSettings.chatId, chat.id))
    .get();
  return normalizeSettings(row?.settings ?? {}, chat.type);
}

export async function saveSettings(chat, settings) {
  const normalized = normalizeSettings(settings, chat.type);
  await db.insert(chatSettings)
    .values({ chatId: chat.id, settings: normalized })
    .onConflictDoUpdate({
      target: chatSettings.chatId,
      set: {
        settings: normalized,
        updatedAt: sql`(unixepoch())`,
      },
    })
    .run();
  return normalized;
}
