import { MESSAGE_TYPES } from "lib/settings";

function button(text, callbackData) {
  return { text, callback_data: callbackData };
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function viewControlsKeyboard(preferences) {
  return {
    inline_keyboard: [
      [
        button(preferences.displayMode === "compact" ? "✅ Compact" : "Compact", "view_compact"),
        button(preferences.displayMode === "full" ? "✅ Full" : "Full", "view_full"),
        button(preferences.displayMode === "raw" ? "✅ Raw JSON" : "Raw JSON", "view_raw"),
      ],
      [
        button(preferences.showForwardInfo ? "✅ Forward Info" : "❌ Forward Info", "toggle_forward"),
        button(preferences.showAuthorInfo ? "✅ Author Info" : "❌ Author Info", "toggle_author"),
      ],
      [
        button(preferences.privacyOptions.maskUserIds ? "✅ Mask User IDs" : "❌ Mask User IDs", "privacy_user_ids"),
        button(preferences.privacyOptions.maskChatIds ? "✅ Mask Chat IDs" : "❌ Mask Chat IDs", "privacy_chat_ids"),
      ],
    ],
  };
}

export function privacyKeyboard(preferences) {
  return {
    inline_keyboard: [
      [button(
        preferences.privacyOptions.maskUserIds ? "✅ Mask User IDs" : "❌ Mask User IDs",
        "privacy_user_ids",
      )],
      [button(
        preferences.privacyOptions.maskChatIds ? "✅ Mask Chat IDs" : "❌ Mask Chat IDs",
        "privacy_chat_ids",
      )],
    ],
  };
}

export function filtersKeyboard(filters) {
  const rows = [[button(
    filters.respondToAll ? "✅ All Messages" : "❌ All Messages",
    "filter_all",
  )]];
  for (let index = 0; index < MESSAGE_TYPES.length; index += 3) {
    rows.push(MESSAGE_TYPES.slice(index, index + 3).map((type) => button(
      filters.enabledTypes[type] ? `✅ ${capitalize(type)}` : `❌ ${capitalize(type)}`,
      `filter_${type}`,
    )));
  }
  rows.push([button("💾 Save Filters", "filter_save")]);
  return { inline_keyboard: rows };
}

export function userPreferencesKeyboard(settings) {
  return {
    inline_keyboard: [
      [button(
        settings.usePerUserPreferences ? "✅ Per-User Preferences" : "❌ Per-User Preferences",
        "userprefs_toggle",
      )],
      [button("📋 View My Preferences", "userprefs_view")],
      [button("🔄 Reset My Preferences", "userprefs_reset")],
    ],
  };
}

export function adminKeyboard(settings) {
  return {
    inline_keyboard: [
      [button(settings.enabled ? "✅ Bot Enabled" : "❌ Bot Disabled", "admin_toggle")],
      [
        button("📋 Export Settings", "admin_export"),
        button("🔄 Reset All Settings", "admin_reset"),
      ],
      [
        button("👥 User Preferences", "admin_userprefs"),
        button("🔍 Message Filters", "admin_filters"),
      ],
    ],
  };
}
