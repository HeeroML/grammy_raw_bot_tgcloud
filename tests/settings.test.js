import { describe, expect, it } from "vitest";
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
} from "../lib/settings.js";

describe("settings", () => {
  it("uses compact mode in private chats and raw mode in groups", () => {
    expect(defaultSettings("private").viewPreferences.displayMode).toBe("compact");
    expect(defaultSettings("supergroup").viewPreferences.displayMode).toBe("raw");
  });

  it("repairs incomplete or invalid persisted settings", () => {
    const settings = normalizeSettings({
      enabled: "yes",
      viewPreferences: { displayMode: "invalid", showAuthorInfo: false },
      messageFilters: { respondToAll: false, enabledTypes: { photo: false } },
    }, "private");
    expect(settings.enabled).toBe(true);
    expect(settings.viewPreferences.displayMode).toBe("compact");
    expect(settings.viewPreferences.showAuthorInfo).toBe(false);
    expect(settings.messageFilters.respondToAll).toBe(false);
    expect(settings.messageFilters.enabledTypes.photo).toBe(false);
    expect(settings.messageFilters.enabledTypes.text).toBe(true);
  });

  it("round-trips exported settings", () => {
    const settings = defaultSettings("private");
    settings.viewPreferences.displayMode = "full";
    settings.messageFilters.respondToAll = false;
    settings.messageFilters.enabledTypes.photo = false;
    settings.usePerUserPreferences = true;
    const code = exportSettings(settings).replace("/import ", "");
    expect(importSettings(code, "private")).toEqual({
      viewPreferences: settings.viewPreferences,
      messageFilters: settings.messageFilters,
      usePerUserPreferences: true,
    });
    expect(importSettings("not-base64", "private")).toBeNull();
  });

  it("creates isolated per-user preferences", () => {
    const settings = defaultSettings("private");
    settings.usePerUserPreferences = true;
    mutablePreferences(settings, 42).displayMode = "raw";
    expect(effectivePreferences(settings, 42).displayMode).toBe("raw");
    expect(effectivePreferences(settings, 43).displayMode).toBe("compact");
    expect(settings.viewPreferences.displayMode).toBe("compact");
  });
});

describe("message routing", () => {
  it("parses commands with bot usernames and arguments", () => {
    expect(parseCommand({ text: "/IMPORT@InspectorBot abc==" })).toEqual({
      name: "import",
      args: "abc==",
    });
    expect(parseCommand({ text: "hello /help" })).toBeNull();
  });

  it("classifies forwarded messages before their media type", () => {
    expect(messageType({ text: "hello", forward_origin: { type: "user" } })).toBe("forward");
    expect(messageType({ photo: [{}] })).toBe("photo");
  });

  it("honors selective message filters", () => {
    const filters = defaultSettings("private").messageFilters;
    filters.respondToAll = false;
    filters.enabledTypes.photo = false;
    expect(shouldProcessMessage(filters, "photo")).toBe(false);
    expect(shouldProcessMessage(filters, "text")).toBe(true);
  });
});
