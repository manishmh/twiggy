import { redirect } from "next/navigation";
import ChatClient from "@/components/chat-client";
import { getServerAccount } from "@/lib/server-session";
import { EMPTY_PREFERENCES, loadActiveOrders, loadPreferences } from "@/lib/order-history";

// Protected route inside the shared ordering shell: tasting (token) sessions
// and onboarded accounts chat here; fresh accounts finish onboarding first.
// Signed-out visitors without a tasting token are bounced client-side (the
// token lives in local storage, invisible to the server).
export default async function ChatPage() {
  const account = await getServerAccount();
  if (account && !account.onboarded) redirect("/onboarding");
  if (!account) return <ChatClient preferences={EMPTY_PREFERENCES} activeOrders={[]} />;
  const [prefs, activeOrders] = await Promise.all([
    loadPreferences(account.userId),
    loadActiveOrders(account.userId),
  ]);
  return <ChatClient preferences={prefs} activeOrders={activeOrders} />;
}
