// Server-side account resolution for route gates.
// Reads the Better Auth cookie session (never a client-supplied user id)
// and maps it to the commerce identity, including the onboarding flag.
import { headers } from "next/headers";
import { auth } from "./auth";
import { prisma } from "./db";

export interface ServerAccount {
  userId: string;
  onboarded: boolean;
  city: string;
  diet: string;
}

/** The signed-in account, or null when there is no valid cookie session. */
export async function getServerAccount(): Promise<ServerAccount | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const link = await prisma.evalUser.findUnique({
    where: { managedSub: session.user.id },
    select: { id: true, onboarded: true, city: true, diet: true },
  });
  if (!link) return null;
  return { userId: link.id, onboarded: link.onboarded, city: link.city, diet: link.diet };
}
