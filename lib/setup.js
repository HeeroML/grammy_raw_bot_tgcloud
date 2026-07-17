import { api } from "sdk";

const commands = [
  { command: "help", description: "Show available commands and features" },
  { command: "toggle", description: "Enable or disable the bot" },
  { command: "mode", description: "Change the display mode" },
  { command: "filter", description: "Choose which message types trigger replies" },
  { command: "privacy", description: "Configure privacy masking" },
  { command: "userprefs", description: "Configure per-user preferences" },
  { command: "admin", description: "Open the admin control panel" },
  { command: "export", description: "Export the current settings" },
  { command: "import", description: "Import settings from an export code" },
];

export default async function setup() {
  const bot = await api.getMe();
  await api.setMyCommands({ commands });
  await api.setMyDescription({
    description: "Inspect Telegram messages, forwarded-message origins, and raw Bot API updates.",
  });
  await api.setMyShortDescription({
    short_description: "Inspect raw Telegram Bot API updates.",
  });
  console.info("Configured bot metadata", { id: bot.id, username: bot.username });
  return { ok: true, username: bot.username };
}
