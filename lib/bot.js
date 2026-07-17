import {
  defaultSettings,
  effectivePreferences,
  exportSettings,
  importSettings,
  messageType,
  mutablePreferences,
  normalizeSettings,
  parseCommand,
  shouldProcessMessage,
} from "lib/settings";
import {
  adminKeyboard,
  filtersKeyboard,
  privacyKeyboard,
  userPreferencesKeyboard,
  viewControlsKeyboard,
} from "lib/keyboards";
import {
  escapeHtml,
  inspectionMessages,
  rawUpdateMessages,
} from "lib/format";
import { loadSettings, saveSettings } from "lib/store";
import {
  answerCallback,
  editCallbackText,
  isUserAdmin,
  safelyEditMarkup,
  sendMessage,
  sendMessages,
} from "lib/telegram";

const START_TEXT = `
<b>👋 Welcome to Message Inspector Bot!</b>

This bot helps you analyze messages and understand how they're structured.

<b>Getting Started:</b>
• Send any message to see its details
• Use the buttons to customize the view
• Type /help to see all available commands

<b>Quick Commands:</b>
/mode — Change how messages are displayed
/filter — Choose which message types to analyze
/privacy — Configure privacy settings
`.trim();

const HELP_TEXT = `
<b>📋 Bot Commands</b>

/help — Show this help message
/toggle — Enable or disable the bot (group admins only)
/mode — Change display mode (compact/full/raw)
/filter — Choose message types to inspect
/privacy — Configure privacy masking
/userprefs — Configure per-user preferences
/admin — Open the admin control panel
/export — Export current settings
/import — Import settings: <code>/import [code]</code>

<b>Features</b>
• Inspect messages and raw Bot API updates
• Analyze forwarded-message origins
• Filter which message types trigger responses
• Mask IDs and phone numbers
• Keep per-user view preferences
• Export and import settings across chats
`.trim();

function enabledMessageTypes(filters) {
  return Object.entries(filters.enabledTypes)
    .filter(([, enabled]) => enabled)
    .map(([type]) => type.charAt(0).toUpperCase() + type.slice(1))
    .join(", ");
}

function filterStatus(filters, subject = "I") {
  if (filters.respondToAll) return `${subject} currently respond${subject === "I" ? "" : "s"} to all message types.`;
  const types = enabledMessageTypes(filters);
  return `${subject} currently respond${subject === "I" ? "" : "s"} to: ${
    types || "No message types (the bot is effectively disabled)"
  }`;
}

function privacyText(preferences) {
  return `
<b>🔒 Privacy Settings</b>

Configure how sensitive information is displayed:

• User IDs: ${preferences.privacyOptions.maskUserIds ? "✅ Masked" : "❌ Visible"}
• Chat IDs: ${preferences.privacyOptions.maskChatIds ? "✅ Masked" : "❌ Visible"}
• Phone Numbers: ✅ Masked

Use the buttons below to toggle settings.
`.trim();
}

function userPreferencesText(settings) {
  return `
<b>👤 User Preferences</b>

Each user can have separate display settings when per-user preferences are enabled.

Current status: ${settings.usePerUserPreferences ? "✅ Enabled" : "❌ Disabled"}
`.trim();
}

function currentPreferencesText(preferences) {
  return `
<b>👤 Your Current Preferences</b>

Display mode: ${escapeHtml(preferences.displayMode)}
Show forward info: ${preferences.showForwardInfo ? "Yes" : "No"}
Show author info: ${preferences.showAuthorInfo ? "Yes" : "No"}
Mask user IDs: ${preferences.privacyOptions.maskUserIds ? "Yes" : "No"}
Mask chat IDs: ${preferences.privacyOptions.maskChatIds ? "Yes" : "No"}
`.trim();
}

function adminText(settings, prefix = "") {
  return `
<b>⚙️ Admin Control Panel</b>

${prefix ? `${escapeHtml(prefix)}\n\n` : ""}Bot status: ${settings.enabled ? "✅ Enabled" : "❌ Disabled"}
Display mode: ${escapeHtml(settings.viewPreferences.displayMode)}
Per-user prefs: ${settings.usePerUserPreferences ? "✅ Enabled" : "❌ Disabled"}
Responding to: ${settings.messageFilters.respondToAll ? "All message types" : "Selected types only"}
`.trim();
}

async function requireAdmin(chat, user) {
  if (chat.type === "private") return true;
  return await isUserAdmin(chat, user);
}

async function runCommand(command, message, settings) {
  const chat = message.chat;
  const user = message.from;

  if (command.name === "start") {
    await sendMessage(chat.id, START_TEXT, { parse_mode: "HTML" });
    return true;
  }
  if (command.name === "help") {
    await sendMessage(chat.id, HELP_TEXT, { parse_mode: "HTML" });
    return true;
  }
  if (command.name === "toggle") {
    if (!await requireAdmin(chat, user)) {
      await sendMessage(chat.id, "⚠️ Only group admins can use this command.");
      return true;
    }
    settings.enabled = !settings.enabled;
    await saveSettings(chat, settings);
    await sendMessage(
      chat.id,
      settings.enabled
        ? "✅ Bot is now enabled in this chat."
        : "🔕 Bot is now disabled in this chat.",
    );
    return true;
  }
  if (command.name === "mode") {
    const preferences = effectivePreferences(settings, user?.id);
    await sendMessage(chat.id, "Select your preferred display options:", {
      reply_markup: viewControlsKeyboard(preferences),
    });
    return true;
  }
  if (command.name === "filter") {
    await sendMessage(chat.id, `${filterStatus(settings.messageFilters)}\n\nSelect message types to toggle:`, {
      reply_markup: filtersKeyboard(settings.messageFilters),
    });
    return true;
  }
  if (command.name === "privacy") {
    const preferences = effectivePreferences(settings, user?.id);
    await sendMessage(chat.id, privacyText(preferences), {
      parse_mode: "HTML",
      reply_markup: privacyKeyboard(preferences),
    });
    return true;
  }
  if (command.name === "userprefs") {
    await sendMessage(chat.id, userPreferencesText(settings), {
      parse_mode: "HTML",
      reply_markup: userPreferencesKeyboard(settings),
    });
    return true;
  }
  if (command.name === "admin") {
    if (!await requireAdmin(chat, user)) {
      await sendMessage(chat.id, "⚠️ Only group admins can use this command.");
      return true;
    }
    await sendMessage(chat.id, adminText(settings), {
      parse_mode: "HTML",
      reply_markup: adminKeyboard(settings),
    });
    return true;
  }
  if (command.name === "export") {
    const exportCommand = exportSettings(settings);
    await sendMessage(
      chat.id,
      "<b>📤 Export Settings</b>\n\n"+
        "Copy the command below and use it in any chat with this bot:\n\n"+
        `<code>${escapeHtml(exportCommand)}</code>`,
      { parse_mode: "HTML" },
    );
    return true;
  }
  if (command.name === "import") {
    if (!command.args) {
      await sendMessage(chat.id, "⚠️ Provide the settings code.\n\nUsage: /import [code]");
      return true;
    }
    const imported = importSettings(command.args.split(/\s+/, 1)[0], chat.type);
    if (!imported) {
      await sendMessage(chat.id, "❌ Invalid import code. Please check it and try again.");
      return true;
    }
    settings.viewPreferences = imported.viewPreferences;
    settings.messageFilters = imported.messageFilters;
    settings.usePerUserPreferences = imported.usePerUserPreferences;
    await saveSettings(chat, settings);
    await sendMessage(chat.id, "✅ Settings imported successfully!");
    return true;
  }
  return false;
}

async function inspectMessage(message, update, settings) {
  if (!settings.enabled) return;
  const type = messageType(message);
  if (!shouldProcessMessage(settings.messageFilters, type)) return;
  const preferences = effectivePreferences(settings, message.from?.id);
  const messages = inspectionMessages(
    update,
    preferences,
    message.from?.id,
    message.forward_origin,
  );
  await sendMessages(message.chat.id, messages, {
    reply_markup: viewControlsKeyboard(preferences),
  });
}

export async function handleMessage(message, ctx) {
  try {
    const settings = await loadSettings(message.chat);
    const command = parseCommand(message);
    if (command && await runCommand(command, message, settings)) return;
    await inspectMessage(message, ctx?.update ?? { message }, settings);
  } catch (error) {
    console.error("Message handler failed", error);
    try {
      await sendMessage(message.chat.id, "Sorry, I encountered an error while processing your message.");
    } catch (replyError) {
      console.error("Could not send the message-handler error reply", replyError);
    }
    throw error;
  }
}

async function handleViewCallback(query, settings, match) {
  const preferences = mutablePreferences(settings, query.from?.id);
  preferences.displayMode = match[1];
  await saveSettings(query.message.chat, settings);
  await answerCallback(query.id, `Display mode changed to: ${match[1]}`);
  await safelyEditMarkup(query, viewControlsKeyboard(preferences));
}

async function handleSectionCallback(query, settings, match) {
  const preferences = mutablePreferences(settings, query.from?.id);
  const key = match[1] === "forward" ? "showForwardInfo" : "showAuthorInfo";
  preferences[key] = !preferences[key];
  await saveSettings(query.message.chat, settings);
  await answerCallback(query.id, `${match[1] === "forward" ? "Forward" : "Author"} info ${
    preferences[key] ? "enabled" : "disabled"
  }`);
  await safelyEditMarkup(query, viewControlsKeyboard(preferences));
}

async function handlePrivacyCallback(query, settings, match) {
  const preferences = mutablePreferences(settings, query.from?.id);
  const key = match[1] === "user_ids" ? "maskUserIds" : "maskChatIds";
  preferences.privacyOptions[key] = !preferences.privacyOptions[key];
  await saveSettings(query.message.chat, settings);
  await answerCallback(
    query.id,
    `${match[1] === "user_ids" ? "User" : "Chat"} IDs will be ${
      preferences.privacyOptions[key] ? "masked" : "shown"
    }`,
  );
  await safelyEditMarkup(query, viewControlsKeyboard(preferences));
}

async function handleFilterCallback(query, settings, match) {
  const option = match[1];
  if (option === "save") {
    await answerCallback(query.id, "Filter settings saved!");
    await editCallbackText(
      query,
      "✅ Message filter settings have been saved.\n\nUse /filter to change them again.",
      { reply_markup: { inline_keyboard: [] } },
    );
    return;
  }
  if (option === "all") {
    settings.messageFilters.respondToAll = !settings.messageFilters.respondToAll;
    await saveSettings(query.message.chat, settings);
    await answerCallback(
      query.id,
      settings.messageFilters.respondToAll
        ? "Now responding to all message types"
        : "Now responding only to selected types",
    );
  } else {
    settings.messageFilters.enabledTypes[option] = !settings.messageFilters.enabledTypes[option];
    await saveSettings(query.message.chat, settings);
    await answerCallback(
      query.id,
      settings.messageFilters.enabledTypes[option]
        ? `Now responding to ${option} messages`
        : `No longer responding to ${option} messages`,
    );
  }
  await safelyEditMarkup(query, filtersKeyboard(settings.messageFilters));
}

async function handleUserPreferencesCallback(query, settings, match) {
  const option = match[1];
  if (option === "toggle") {
    settings.usePerUserPreferences = !settings.usePerUserPreferences;
    await saveSettings(query.message.chat, settings);
    await answerCallback(
      query.id,
      settings.usePerUserPreferences
        ? "Per-user preferences enabled"
        : "Per-user preferences disabled",
    );
    await safelyEditMarkup(query, userPreferencesKeyboard(settings));
    return;
  }
  if (option === "view") {
    await answerCallback(query.id, "Showing your preferences");
    await sendMessage(
      query.message.chat.id,
      currentPreferencesText(effectivePreferences(settings, query.from?.id)),
      { parse_mode: "HTML" },
    );
    return;
  }
  const key = String(query.from.id);
  const existed = key in settings.userPreferences;
  delete settings.userPreferences[key];
  if (existed) await saveSettings(query.message.chat, settings);
  await answerCallback(
    query.id,
    existed ? "Your preferences were reset to group defaults" : "You're already using group defaults",
  );
}

async function handleAdminCallback(query, settings, match) {
  const chat = query.message.chat;
  if (!await requireAdmin(chat, query.from)) {
    await answerCallback(query.id, "⚠️ Only admins can use this feature", true);
    return;
  }
  const option = match[1];
  if (option === "toggle") {
    settings.enabled = !settings.enabled;
    await saveSettings(chat, settings);
    await answerCallback(query.id, settings.enabled ? "Bot enabled in this chat" : "Bot disabled in this chat");
    await safelyEditMarkup(query, adminKeyboard(settings));
    return;
  }
  if (option === "export") {
    await answerCallback(query.id, "Generated export command");
    await sendMessage(
      chat.id,
      `<b>📤 Export Settings</b>\n\nCopy and use this command in another chat:\n\n<code>${
        escapeHtml(exportSettings(settings))
      }</code>`,
      { parse_mode: "HTML" },
    );
    return;
  }
  if (option === "reset") {
    settings = defaultSettings(chat.type);
    await saveSettings(chat, settings);
    await answerCallback(query.id, "All settings reset to defaults");
    await editCallbackText(query, adminText(settings, "All settings have been reset to defaults."), {
      parse_mode: "HTML",
      reply_markup: adminKeyboard(settings),
    });
    return;
  }
  if (option === "userprefs") {
    await answerCallback(query.id, "Opening user preferences panel");
    await editCallbackText(query, userPreferencesText(settings), {
      parse_mode: "HTML",
      reply_markup: userPreferencesKeyboard(settings),
    });
    return;
  }
  await answerCallback(query.id, "Opening message filters panel");
  await editCallbackText(
    query,
    `${filterStatus(settings.messageFilters, "The bot")}\n\nSelect message types to toggle:`,
    { reply_markup: filtersKeyboard(settings.messageFilters) },
  );
}

export async function handleCallbackQuery(query) {
  try {
    const chat = query.message?.chat;
    if (!chat || typeof query.data !== "string") {
      await answerCallback(query.id, "This control is no longer available.", true);
      return;
    }
    const settings = await loadSettings(chat);
    let match;
    if ((match = query.data.match(/^view_(compact|full|raw)$/))) {
      await handleViewCallback(query, settings, match);
    } else if ((match = query.data.match(/^toggle_(forward|author)$/))) {
      await handleSectionCallback(query, settings, match);
    } else if ((match = query.data.match(/^privacy_(user_ids|chat_ids)$/))) {
      await handlePrivacyCallback(query, settings, match);
    } else if ((match = query.data.match(/^filter_(all|text|photo|video|document|audio|sticker|animation|voice|poll|location|contact|forward|save)$/))) {
      await handleFilterCallback(query, settings, match);
    } else if ((match = query.data.match(/^userprefs_(toggle|view|reset)$/))) {
      await handleUserPreferencesCallback(query, settings, match);
    } else if ((match = query.data.match(/^admin_(toggle|export|reset|userprefs|filters)$/))) {
      await handleAdminCallback(query, settings, match);
    } else {
      await answerCallback(query.id, "Unknown control.");
    }
  } catch (error) {
    console.error("Callback-query handler failed", error);
    try {
      await answerCallback(query.id, "Something went wrong. Please try again.", true);
    } catch (answerError) {
      console.error("Could not answer failed callback query", answerError);
    }
    throw error;
  }
}

export async function handleMyChatMember(chatMemberUpdated, ctx) {
  const status = chatMemberUpdated.new_chat_member?.status;
  if (status !== "member" && status !== "administrator") return;
  const chat = chatMemberUpdated.chat;
  try {
    const current = await loadSettings(chat);
    const settings = normalizeSettings({ ...current, enabled: true }, chat.type);
    await saveSettings(chat, settings);
    const preferences = effectivePreferences(settings, chatMemberUpdated.from?.id);
    await sendMessages(
      chat.id,
      rawUpdateMessages(
        ctx?.update ?? { my_chat_member: chatMemberUpdated },
        preferences.privacyOptions,
        "🤖 BOT ADDED TO CHAT",
      ),
    );
    await sendMessage(
      chat.id,
      "👋 Hello! I'll analyze messages and show their details.\n\n"+
        "• Use /help to learn about commands\n"+
        "• Use /toggle to enable or disable me\n"+
        "• Use /mode to change display settings\n"+
        "• Use /filter to select message types\n"+
        "• Use /privacy to configure masking",
    );
  } catch (error) {
    console.error("My-chat-member handler failed", error);
    throw error;
  }
}
