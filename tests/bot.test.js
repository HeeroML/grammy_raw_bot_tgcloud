import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings } from "../lib/settings.js";

const mocks = vi.hoisted(() => ({
  answerCallback: vi.fn(),
  editCallbackText: vi.fn(),
  isUserAdmin: vi.fn(),
  loadSettings: vi.fn(),
  safelyEditMarkup: vi.fn(),
  saveSettings: vi.fn(),
  sendMessage: vi.fn(),
  sendMessages: vi.fn(),
}));

vi.mock("lib/store", () => ({
  loadSettings: mocks.loadSettings,
  saveSettings: mocks.saveSettings,
}));

vi.mock("lib/telegram", () => ({
  answerCallback: mocks.answerCallback,
  editCallbackText: mocks.editCallbackText,
  isUserAdmin: mocks.isUserAdmin,
  safelyEditMarkup: mocks.safelyEditMarkup,
  sendMessage: mocks.sendMessage,
  sendMessages: mocks.sendMessages,
}));

import { handleCallbackQuery, handleMessage, handleMyChatMember } from "../lib/bot.js";

const privateChat = { id: 42, type: "private" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadSettings.mockResolvedValue(defaultSettings("private"));
  mocks.saveSettings.mockImplementation(async (_chat, settings) => settings);
  mocks.isUserAdmin.mockResolvedValue(false);
});

describe("message handler", () => {
  it("routes known commands without also inspecting them", async () => {
    const message = { message_id: 1, chat: privateChat, from: { id: 42 }, text: "/help" };
    await handleMessage(message, { update: { update_id: 1, message } });
    expect(mocks.sendMessage).toHaveBeenCalledOnce();
    expect(mocks.sendMessage.mock.calls[0][1]).toContain("Bot Commands");
    expect(mocks.sendMessages).not.toHaveBeenCalled();
  });

  it("formats ordinary messages and attaches controls", async () => {
    const message = { message_id: 1, chat: privateChat, from: { id: 42 }, text: "hello" };
    await handleMessage(message, { update: { update_id: 1, message } });
    expect(mocks.sendMessages).toHaveBeenCalledOnce();
    expect(mocks.sendMessages.mock.calls[0][1][0]).toContain("MESSAGE INFO");
    expect(mocks.sendMessages.mock.calls[0][2].reply_markup.inline_keyboard).not.toHaveLength(0);
  });

  it("does not let a non-admin toggle a group", async () => {
    const chat = { id: -1001, type: "supergroup" };
    mocks.loadSettings.mockResolvedValue(defaultSettings(chat.type));
    const message = { message_id: 1, chat, from: { id: 7 }, text: "/toggle" };
    await handleMessage(message, { update: { update_id: 1, message } });
    expect(mocks.saveSettings).not.toHaveBeenCalled();
    expect(mocks.sendMessage.mock.calls[0][1]).toContain("Only group admins");
  });
});

describe("callback handler", () => {
  it("persists display-mode changes and updates the keyboard", async () => {
    const query = {
      id: "callback-1",
      from: { id: 42 },
      data: "view_raw",
      message: { message_id: 5, chat: privateChat },
    };
    await handleCallbackQuery(query);
    expect(mocks.saveSettings).toHaveBeenCalledOnce();
    expect(mocks.saveSettings.mock.calls[0][1].viewPreferences.displayMode).toBe("raw");
    expect(mocks.answerCallback).toHaveBeenCalledWith("callback-1", "Display mode changed to: raw");
    expect(mocks.safelyEditMarkup).toHaveBeenCalledOnce();
  });
});

describe("membership handler", () => {
  it("enables the bot and announces a successful add", async () => {
    const chat = { id: -1001, type: "supergroup" };
    mocks.loadSettings.mockResolvedValue({ ...defaultSettings(chat.type), enabled: false });
    const update = {
      chat,
      from: { id: 7 },
      new_chat_member: { status: "member" },
    };
    await handleMyChatMember(update, { update: { update_id: 9, my_chat_member: update } });
    expect(mocks.saveSettings.mock.calls[0][1].enabled).toBe(true);
    expect(mocks.sendMessages).toHaveBeenCalledOnce();
    expect(mocks.sendMessage).toHaveBeenCalledOnce();
  });
});
