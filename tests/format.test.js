import { describe, expect, it } from "vitest";
import { applyPrivacyMask, inspectionMessages } from "../lib/format.js";
import { defaultSettings } from "../lib/settings.js";

describe("update formatting", () => {
  it("escapes message text before placing it in HTML", () => {
    const preferences = defaultSettings("private").viewPreferences;
    const message = {
      message_id: 7,
      from: { id: 12345678 },
      chat: { id: 12345678, type: "private" },
      text: "<b>not markup</b> & more",
    };
    const output = inspectionMessages({ update_id: 1, message }, preferences, message.from.id);
    expect(output[0]).toContain("&lt;b&gt;not markup&lt;/b&gt; &amp; more");
  });

  it("masks IDs and phone numbers without retaining the sensitive value", () => {
    const masked = applyPrivacyMask(
      "user 123456789 chat -100123456789 phone +15551234567",
      { maskUserIds: true, maskChatIds: true, maskPhoneNumbers: true },
    );
    expect(masked).not.toContain("123456789");
    expect(masked).not.toContain("-100123456789");
    expect(masked).not.toContain("+15551234567");
  });

  it("chunks large raw updates below Telegram's message limit", () => {
    const preferences = defaultSettings("supergroup").viewPreferences;
    const message = {
      message_id: 1,
      from: { id: 42 },
      chat: { id: -100123, type: "supergroup" },
      text: "&<>".repeat(5000),
    };
    const output = inspectionMessages({ update_id: 1, message }, preferences, 42);
    expect(output.length).toBeGreaterThan(1);
    expect(Math.max(...output.map((part) => part.length))).toBeLessThanOrEqual(4096);
  });
});
