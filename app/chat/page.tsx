import { redirect } from "next/navigation";
import ChatClient from "@/components/chat-client";
import { getServerAccount } from "@/lib/server-session";

// Protected route: tasting (token) sessions and accounts with finished
// profiles chat here; fresh accounts finish onboarding first. Signed-out
// visitors without a tasting token are bounced client-side (the token
// lives in local storage, invisible to the server).
export default async function ChatPage() {
  const account = await getServerAccount();
  if (account && !account.onboarded) redirect("/onboarding");
  return <ChatClient />;
}
