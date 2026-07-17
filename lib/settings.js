export const MESSAGE_TYPES = [
  "text",
  "photo",
  "video",
  "document",
  "audio",
  "sticker",
  "animation",
  "voice",
  "poll",
  "location",
  "contact",
  "forward",
];

const DISPLAY_MODES = new Set(["compact", "full", "raw"]);
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function defaultViewPreferences(chatType) {
  const groupLike = ["group", "supergroup", "channel"].includes(chatType);
  return {
    displayMode: groupLike ? "raw" : "compact",
    showForwardInfo: true,
    showAuthorInfo: true,
    privacyOptions: {
      maskUserIds: false,
      maskPhoneNumbers: true,
      maskChatIds: false,
    },
  };
}

export function defaultMessageFilters() {
  return {
    enabledTypes: Object.fromEntries(MESSAGE_TYPES.map((type) => [type, true])),
    respondToAll: true,
  };
}

export function defaultSettings(chatType) {
  return {
    enabled: true,
    viewPreferences: defaultViewPreferences(chatType),
    messageFilters: defaultMessageFilters(),
    usePerUserPreferences: false,
    userPreferences: {},
  };
}

function normalizeViewPreferences(value, chatType) {
  const fallback = defaultViewPreferences(chatType);
  const privacy = value?.privacyOptions;
  return {
    displayMode: DISPLAY_MODES.has(value?.displayMode)
      ? value.displayMode
      : fallback.displayMode,
    showForwardInfo: bool(value?.showForwardInfo, fallback.showForwardInfo),
    showAuthorInfo: bool(value?.showAuthorInfo, fallback.showAuthorInfo),
    privacyOptions: {
      maskUserIds: bool(privacy?.maskUserIds, fallback.privacyOptions.maskUserIds),
      maskPhoneNumbers: bool(
        privacy?.maskPhoneNumbers,
        fallback.privacyOptions.maskPhoneNumbers,
      ),
      maskChatIds: bool(privacy?.maskChatIds, fallback.privacyOptions.maskChatIds),
    },
  };
}

function normalizeMessageFilters(value) {
  const fallback = defaultMessageFilters();
  const enabled = value?.enabledTypes;
  return {
    enabledTypes: Object.fromEntries(
      MESSAGE_TYPES.map((type) => [type, bool(enabled?.[type], fallback.enabledTypes[type])]),
    ),
    respondToAll: bool(value?.respondToAll, fallback.respondToAll),
  };
}

export function normalizeSettings(value = {}, chatType) {
  const fallback = defaultSettings(chatType);
  const userPreferences = {};
  if (value?.userPreferences && typeof value.userPreferences === "object") {
    for (const [userId, entry] of Object.entries(value.userPreferences)) {
      if (!/^\d+$/.test(userId) || !entry || typeof entry !== "object") continue;
      userPreferences[userId] = {
        viewPreferences: normalizeViewPreferences(entry.viewPreferences, chatType),
      };
    }
  }

  return {
    enabled: bool(value?.enabled, fallback.enabled),
    viewPreferences: normalizeViewPreferences(value?.viewPreferences, chatType),
    messageFilters: normalizeMessageFilters(value?.messageFilters),
    usePerUserPreferences: bool(
      value?.usePerUserPreferences,
      fallback.usePerUserPreferences,
    ),
    userPreferences,
  };
}

export function effectivePreferences(settings, userId) {
  if (!settings.usePerUserPreferences || userId === undefined) {
    return settings.viewPreferences;
  }
  return settings.userPreferences[String(userId)]?.viewPreferences
    ?? settings.viewPreferences;
}

export function mutablePreferences(settings, userId) {
  if (!settings.usePerUserPreferences || userId === undefined) {
    return settings.viewPreferences;
  }
  const key = String(userId);
  settings.userPreferences[key] ??= {
    viewPreferences: clone(settings.viewPreferences),
  };
  return settings.userPreferences[key].viewPreferences;
}

export function messageType(message) {
  if (!message) return null;
  if (message.forward_origin) return "forward";
  return MESSAGE_TYPES.find((type) => type !== "forward" && message[type] !== undefined)
    ?? null;
}

export function shouldProcessMessage(filters, type) {
  if (!type || filters?.respondToAll !== false) return true;
  return filters.enabledTypes?.[type] === true;
}

export function parseCommand(message) {
  if (typeof message?.text !== "string") return null;
  const match = message.text.match(
    /^\/([a-z0-9_]+)(?:@[a-z0-9_]+)?(?:\s+([\s\S]*))?$/i,
  );
  if (!match) return null;
  return {
    name: match[1].toLowerCase(),
    args: match[2]?.trim() ?? "",
  };
}

function encodeBase64(text) {
  let output = "";
  for (let offset = 0; offset < text.length; offset += 3) {
    const a = text.charCodeAt(offset);
    const b = offset + 1 < text.length ? text.charCodeAt(offset + 1) : NaN;
    const c = offset + 2 < text.length ? text.charCodeAt(offset + 2) : NaN;
    if (a > 255 || b > 255 || c > 255) throw new Error("Export contains non-ASCII data");
    const bits = (a << 16) | ((Number.isNaN(b) ? 0 : b) << 8) | (Number.isNaN(c) ? 0 : c);
    output += BASE64[(bits >> 18) & 63];
    output += BASE64[(bits >> 12) & 63];
    output += Number.isNaN(b) ? "=" : BASE64[(bits >> 6) & 63];
    output += Number.isNaN(c) ? "=" : BASE64[bits & 63];
  }
  return output;
}

function decodeBase64(value) {
  if (typeof value !== "string" || value.length === 0 || value.length % 4 !== 0) {
    throw new Error("Invalid Base64 length");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) throw new Error("Invalid Base64 data");
  let output = "";
  for (let offset = 0; offset < value.length; offset += 4) {
    const chars = value.slice(offset, offset + 4);
    const indices = [...chars].map((char) => char === "=" ? 0 : BASE64.indexOf(char));
    if (indices.some((index) => index < 0)) throw new Error("Invalid Base64 data");
    const bits = (indices[0] << 18) | (indices[1] << 12) | (indices[2] << 6) | indices[3];
    output += String.fromCharCode((bits >> 16) & 255);
    if (chars[2] !== "=") output += String.fromCharCode((bits >> 8) & 255);
    if (chars[3] !== "=") output += String.fromCharCode(bits & 255);
  }
  return output;
}

export function exportSettings(settings) {
  return `/import ${encodeBase64(JSON.stringify({
    v: settings.viewPreferences,
    f: settings.messageFilters,
    u: settings.usePerUserPreferences,
  }))}`;
}

export function importSettings(value, chatType) {
  try {
    const parsed = JSON.parse(decodeBase64(value));
    if (!parsed || typeof parsed !== "object") return null;
    return {
      viewPreferences: normalizeViewPreferences(parsed.v, chatType),
      messageFilters: normalizeMessageFilters(parsed.f),
      usePerUserPreferences: bool(parsed.u, false),
    };
  } catch (error) {
    console.warn("Could not import settings", error);
    return null;
  }
}
