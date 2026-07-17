import { describe, expect, it } from "vitest";
import { filtersKeyboard, viewControlsKeyboard } from "../lib/keyboards.js";
import { defaultSettings } from "../lib/settings.js";

describe("inline keyboards", () => {
  it("marks the active display mode", () => {
    const preferences = defaultSettings("private").viewPreferences;
    const keyboard = viewControlsKeyboard(preferences);
    expect(keyboard.inline_keyboard[0][0].text).toBe("✅ Compact");
    expect(keyboard.inline_keyboard[0][2].callback_data).toBe("view_raw");
  });

  it("includes every supported filter and a save action", () => {
    const filters = defaultSettings("private").messageFilters;
    const buttons = filtersKeyboard(filters).inline_keyboard.flat();
    expect(buttons.some((entry) => entry.callback_data === "filter_forward")).toBe(true);
    expect(buttons.at(-1).callback_data).toBe("filter_save");
  });
});
