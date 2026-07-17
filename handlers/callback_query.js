import { handleCallbackQuery } from "lib/bot";

export default async function (callbackQuery, ctx) {
  await handleCallbackQuery(callbackQuery, ctx);
}
