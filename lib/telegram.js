import { api, BotApiError } from "sdk";

export async function sendMessage(chatId, text, options = {}) {
  return await api.sendMessage({ chat_id: chatId, text, ...options });
}

export async function sendMessages(chatId, messages, options = {}) {
  for (let index = 0; index < messages.length; index += 1) {
    const isLast = index === messages.length - 1;
    await sendMessage(chatId, messages[index], {
      parse_mode: "HTML",
      ...(isLast ? options : {}),
    });
  }
}

export async function answerCallback(callbackQueryId, text, showAlert = false) {
  await api.answerCallbackQuery({
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert,
  });
}

function callbackTarget(query) {
  if (query.inline_message_id) return { inline_message_id: query.inline_message_id };
  if (query.message?.chat?.id !== undefined && query.message?.message_id !== undefined) {
    return {
      chat_id: query.message.chat.id,
      message_id: query.message.message_id,
    };
  }
  return null;
}

export async function editCallbackMarkup(query, replyMarkup) {
  const target = callbackTarget(query);
  if (!target) return;
  await api.editMessageReplyMarkup({ ...target, reply_markup: replyMarkup });
}

export async function editCallbackText(query, text, options = {}) {
  const target = callbackTarget(query);
  if (!target) return;
  await api.editMessageText({ ...target, text, ...options });
}

export async function safelyEditMarkup(query, replyMarkup) {
  try {
    await editCallbackMarkup(query, replyMarkup);
  } catch (error) {
    if (error instanceof BotApiError && error.description?.includes("message is not modified")) {
      return;
    }
    console.warn("Could not update callback message markup", error);
  }
}

export async function isUserAdmin(chat, user) {
  if (!chat || !user || !["group", "supergroup"].includes(chat.type)) return false;
  try {
    const member = await api.getChatMember({ chat_id: chat.id, user_id: user.id });
    return member.status === "administrator" || member.status === "creator";
  } catch (error) {
    console.warn("Could not verify group administrator", error);
    return false;
  }
}
