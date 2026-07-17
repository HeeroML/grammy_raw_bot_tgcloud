# Grammy Raw Bot — Telegram Serverless

A Telegram message inspector that shows compact, detailed, or raw Bot API
updates. This is the Telegram Serverless edition of
[`HeeroML/grammy_raw_bot`](https://github.com/HeeroML/grammy_raw_bot).

It runs entirely on Telegram's infrastructure: no VPS, webhook endpoint, bot
token environment variable, or external session service is required.

## Features

- Compact, detailed, and chunked raw-JSON views.
- Forwarded-message origin and author details.
- Filters for text, media, polls, locations, contacts, and forwards.
- User-ID, chat-ID, and phone-number masking.
- Optional per-user preferences inside each chat.
- Admin-only group controls.
- Settings export/import.
- Durable settings in the bot's built-in SQLite-backed database.

## Runtime layout

```text
handlers/message.js          Messages and commands
handlers/callback_query.js   Inline-keyboard controls
handlers/my_chat_member.js   Bot-added events
lib/                         Shared logic and Bot API helpers
schema.js                    Persistent chat settings
```

Only `schema.js` and JavaScript files below `handlers/` and `lib/` are deployed.
Tests, documentation, and npm dependencies stay local.

## Deploy from scratch

Prerequisites: Node.js 20 or newer, npm, and a Telegram bot you control.

### 1. Prepare the bot

Create a bot with [@BotFather](https://t.me/BotFather), or choose a non-production
bot for the first deployment. In BotFather, open the bot, choose **Serverless**,
and enable it.

Enabling Telegram Serverless gives the platform control of that bot's webhook.
If the same bot currently runs the original Deno deployment, that deployment
will stop receiving updates when the webhook moves to Telegram Serverless.

### 2. Clone and install

```bash
git clone https://github.com/HeeroML/grammy_raw_bot_tgcloud.git
cd grammy_raw_bot_tgcloud
npm install
```

Initialize the machine-local `.tgcloud/` state. The directory is gitignored and
must be created separately in every clone:

```bash
npx tgcloud init --no-git
```

The initializer does not overwrite the bot files already in the repository.

### 3. Link the repository to the bot

In BotFather, open **Serverless → CLI Access → Access token**. This is a separate
token from the normal Bot API token.

```bash
npx tgcloud login
```

Paste the CLI access token when prompted. It is stored only under `.tgcloud/`.

### 4. Validate and deploy

```bash
npm test
npx tgcloud status
npx tgcloud push
```

`push` deploys code and the schema declaration, but it deliberately does not
change the database.

### 5. Create the settings table

```bash
npx tgcloud migrate
```

Review and accept the safe creation of `chat_settings`. Do this before sending
test updates to the bot.

### 6. Configure commands and metadata

```bash
npx tgcloud run lib/setup
```

This calls `setMyCommands`, `setMyDescription`, and `setMyShortDescription`
through Telegram's pre-authenticated SDK.

### 7. Verify the webhook

```bash
npx tgcloud webhook
```

The webhook should point to Telegram Serverless and its allowed updates should
match `message`, `callback_query`, and `my_chat_member`. If the CLI reports drift:

```bash
npx tgcloud webhook sync
```

Do not add `--drop-pending`; that would discard queued user updates.

### 8. Smoke test

Open the bot in Telegram and test:

1. Send `/start` and `/help`.
2. Send or forward a message.
3. Switch among Compact, Full, and Raw JSON.
4. Toggle a privacy option and verify the next inspected update is masked.
5. In a test group, verify `/toggle` is restricted to administrators.

You can also invoke a handler on the platform with local code:

```bash
npx tgcloud run handlers/message \
  '{ message_id: 1, from: { id: 42 }, chat: { id: 42, type: "private" }, text: "/help" }' \
  --ctx '{ update: { update_id: 1, message: { message_id: 1, from: { id: 42 }, chat: { id: 42, type: "private" }, text: "/help" } } }'
```

## Updating an existing deployment

```bash
git pull --ff-only
npm install
npm test
npx tgcloud status
npx tgcloud push
```

Run `npx tgcloud migrate` only when `schema.js` changed. Finish with
`npx tgcloud webhook` to confirm the platform-managed webhook is healthy.

## Differences from the Deno edition

- Telegram's `sdk.api` replaces grammY and the Deno webhook server.
- Telegram's database replaces `grammy_storages/freeStorage`.
- Existing settings in the old storage service are not migrated automatically.
- `my_chat_member` handles bot-added events without subscribing to every member
  change in busy groups.
- Raw JSON is split across multiple Telegram messages when necessary.
- Telegram Serverless currently cannot download or upload new file bytes. This
  bot only inspects file metadata, so normal inspection is unaffected.

## Development

```bash
npm test             # runtime-import validation + unit tests
npm run status       # local diff against the tgcloud snapshot
npm run deploy       # push changed modules
npm run migrate      # apply reviewed schema changes
npm run setup:bot    # update commands and descriptions
npm run webhook      # inspect webhook health
```

Runtime modules must use bare imports such as `lib/settings`, `schema`, and
`sdk/db`. Relative imports and npm packages are not available inside Telegram's
V8 isolate. See [`docs/tgcloud-sdk.md`](docs/tgcloud-sdk.md) for the bundled SDK.

## License

GNU GPLv3, matching the original project.
