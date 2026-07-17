import { handleMyChatMember } from "lib/bot";

export default async function (chatMemberUpdated, ctx) {
  await handleMyChatMember(chatMemberUpdated, ctx);
}
