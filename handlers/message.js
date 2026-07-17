import { handleMessage } from "lib/bot";

export default async function (message, ctx) {
  await handleMessage(message, ctx);
}
