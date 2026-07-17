function escapeCharacter(character) {
  if (character === "&") return "&amp;";
  if (character === "<") return "&lt;";
  if (character === ">") return "&gt;";
  return character;
}

export function escapeHtml(value) {
  return [...String(value)].map(escapeCharacter).join("");
}

export function applyPrivacyMask(text, options) {
  let result = String(text);
  if (options?.maskChatIds) {
    result = result.replace(/-100\d{6,16}/g, "[masked chat id]");
  }
  if (options?.maskUserIds) {
    result = result.replace(/(?<![-\d])\d{6,16}(?!\d)/g, "[masked id]");
  }
  if (options?.maskPhoneNumbers !== false) {
    result = result.replace(/\+\d{7,15}/g, "[masked phone]");
  }
  return result;
}

function forwardedSection(origin) {
  if (!origin) return "";
  if (origin.type === "user") {
    const sender = origin.sender_user;
    return `<b>📨 FORWARDED MESSAGE</b>\n<b>From User:</b>\nName: ${escapeHtml(
      `${sender?.first_name ?? ""} ${sender?.last_name ?? ""}`.trim(),
    )}\nID: <code>${sender?.id ?? "Unknown"}</code>\n\n`;
  }
  if (origin.type === "hidden_user") {
    return `<b>📨 FORWARDED MESSAGE</b>\n<b>From Hidden User:</b>\nName: ${escapeHtml(
      origin.sender_user_name ?? "Unknown",
    )}\n\n`;
  }
  if (origin.type === "chat") {
    const signature = origin.author_signature
      ? `Author Signature: ${escapeHtml(origin.author_signature)}\n`
      : "";
    return `<b>📨 FORWARDED MESSAGE</b>\n<b>From Chat:</b>\nTitle: ${escapeHtml(
      origin.sender_chat?.title ?? "No Chat Title",
    )}\nID: <code>${origin.sender_chat?.id ?? "Unknown"}</code>\n${signature}\n`;
  }
  if (origin.type === "channel") {
    const signature = origin.author_signature
      ? `Author Signature: ${escapeHtml(origin.author_signature)}\n`
      : "";
    return `<b>📨 FORWARDED MESSAGE</b>\n<b>From Channel:</b>\nTitle: ${escapeHtml(
      origin.chat?.title ?? "No Chat Title",
    )}\nID: <code>${origin.chat?.id ?? "Unknown"}</code>\nOriginal Message ID: <code>${
      origin.message_id ?? "Unknown"
    }</code>\n${signature}\n`;
  }
  return `<b>📨 FORWARDED MESSAGE</b>\n<b>From Unknown Origin Type:</b> ${escapeHtml(
    origin.type ?? "unknown",
  )}\n\n`;
}

function summarySection(message, detailed) {
  const kind = message?.text
    ? "Text"
    : message?.photo
    ? "Photo"
    : message?.video
    ? "Video"
    : message?.document
    ? "Document"
    : message?.audio
    ? "Audio"
    : message?.sticker
    ? "Sticker"
    : message?.animation
    ? "Animation"
    : message?.voice
    ? "Voice"
    : message?.poll
    ? "Poll"
    : message?.location
    ? "Location"
    : message?.contact
    ? "Contact"
    : "Other";
  const content = message?.text
    ? `\n<b>Content:</b> <code>${escapeHtml(message.text.slice(0, 100))}</code>${
      message.text.length > 100 ? "…" : ""
    }`
    : "";
  return `<b>${detailed ? "📝 DETAILED MESSAGE INFO" : "📝 MESSAGE INFO"}</b>\n`+
    `<b>Type:</b> ${kind}${content}\n`+
    `<b>Message ID:</b> <code>${message?.message_id ?? "Unknown"}</code>\n`+
    `<b>Chat ID:</b> <code>${message?.chat?.id ?? "Unknown"}</code>\n\n`;
}

function escapedChunks(value, maximumLength = 3400) {
  const chunks = [];
  let current = "";
  for (const character of String(value)) {
    const escaped = escapeCharacter(character);
    if (current.length > 0 && current.length + escaped.length > maximumLength) {
      chunks.push(current);
      current = "";
    }
    current += escaped;
  }
  if (current || chunks.length === 0) chunks.push(current);
  return chunks;
}

export function rawUpdateMessages(update, privacyOptions, title = "🔄 RAW UPDATE") {
  const raw = applyPrivacyMask(JSON.stringify(update, null, 2), privacyOptions);
  const chunks = escapedChunks(raw);
  return chunks.map((chunk, index) => {
    const suffix = chunks.length > 1 ? ` (${index + 1}/${chunks.length})` : "";
    return `<b>${title}${suffix}</b>\n<pre><code class="language-json">${chunk}</code></pre>`;
  });
}

export function inspectionMessages(update, preferences, author, forwardOrigin) {
  const privacy = preferences.privacyOptions;
  let prefix = "";
  if (forwardOrigin && preferences.showForwardInfo) prefix += forwardedSection(forwardOrigin);
  if (author !== undefined && preferences.showAuthorInfo) {
    prefix += `<b>👤 AUTHOR</b>\n<b>ID:</b> <code>${author}</code>\n\n`;
  }
  prefix = applyPrivacyMask(prefix, privacy);

  if (preferences.displayMode === "compact") {
    const compact = applyPrivacyMask(summarySection(update.message, false), privacy);
    return [`${prefix}${compact}<i>Use the buttons below to customize the view.</i>`];
  }

  const raw = rawUpdateMessages(update, privacy);
  if (preferences.displayMode === "full") {
    const summary = applyPrivacyMask(summarySection(update.message, true), privacy);
    return [`${prefix}${summary}`, ...raw];
  }
  return prefix ? [prefix.trimEnd(), ...raw] : raw;
}
