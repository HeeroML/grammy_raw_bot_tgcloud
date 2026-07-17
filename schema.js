import { integer, json, sql, table } from "sdk/db";

// One durable settings document per chat. Telegram IDs fit safely in SQLite's
// INTEGER type and in JavaScript's safe integer range.
export const chatSettings = table("chat_settings", {
  chatId: integer("chat_id").primaryKey(),
  settings: json("settings").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
