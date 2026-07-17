# AGENTS.md

This is the Telegram Serverless edition of Grammy Raw Bot, a Telegram message
and raw-update inspector. The full platform SDK reference is in
[`docs/tgcloud-sdk.md`](docs/tgcloud-sdk.md).

## Runtime layout

| Path | Purpose |
| --- | --- |
| `schema.js` | Persistent chat-settings schema. |
| `lib/` | Shared bot logic, formatting, keyboards, storage, and Bot API helpers. |
| `handlers/` | Telegram update entrypoints: `message`, `callback_query`, and `my_chat_member`. |
| `tests/` | Local unit tests; not deployed. |
| `.tgcloud/` | Local CLI state; gitignored and never edited manually. |

Only `schema.js` and JavaScript files below `lib/` and `handlers/` are deployed.

## Runtime constraints

- Import project code by bare name: `from "lib/settings"`, never a relative
  path or `.js` extension.
- Runtime imports may only reference `sdk`, `sdk/db`, `schema`, or project
  modules. There is no filesystem and no npm package loading in the isolate.
- Handler default exports receive the update payload first and `{ update }` as
  the second argument.
- Every database operation is asynchronous and must be awaited.
- The Bot API is already authenticated. Call `api.method({ snake_case: value })`.
- Do not add a bot token, webhook, HTTP server, or polling loop.

## Validation and deployment

```bash
npm test
npm run status
npm run deploy
npm run migrate       # required only when schema.js changes
npm run setup:bot     # updates commands and descriptions
npm run webhook
```

Deploying code never migrates the database. Keep `push` and `migrate` as
separate reviewed steps.
