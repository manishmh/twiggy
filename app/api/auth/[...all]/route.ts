// Better Auth handler: sign-up / sign-in / sign-out / session endpoints.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";

export const { POST, GET } = toNextJsHandler(auth);
