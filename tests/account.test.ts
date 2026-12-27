// Better Auth account tests: signup, login, logout, cookie sessions,
// profile persistence, per-user isolation, and eval-token compatibility.
// Run against the dev branch database.
import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { prisma } from "../lib/db";
import { isAuthError, resolveAppUser, resolveBearer } from "../lib/auth-tokens";
import { GET as authGET, POST as authPOST } from "../app/api/auth/[...all]/route";
import { GET as profileGET, PATCH as profilePATCH } from "../app/api/profile/route";
import { GET as cartGET } from "../app/api/cart/route";

const stamp = () => `${Date.now()}-${randomBytes(4).toString("hex")}`;
const email = () => `genie-${stamp()}@example.com`;

function baReq(path: string, body?: unknown, cookie?: string): Request {
  return new Request(`http://localhost${path}`, {
    method: body === undefined && !path.includes("sign-out") ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function sessionCookie(res: Response): string {
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const hit = setCookies.find((c) => c.startsWith("better-auth.session_token="));
  if (!hit) throw new Error("no session cookie set");
  return hit.split(";")[0];
}

async function signup(e: string, password = "correct-horse-9") {
  return authPOST(baReq("/api/auth/sign-up/email", { name: "Genie Tester", email: e, password }));
}

describe("better-auth signup", () => {
  it("creates a user, a commerce identity, and rejects duplicates/weak input", async () => {
    const e = email();
    const res = await signup(e);
    expect(res.status).toBe(200);
    const baUser = await prisma.user.findUniqueOrThrow({ where: { email: e } });
    const link = await prisma.evalUser.findUnique({ where: { managedSub: baUser.id } });
    expect(link).not.toBeNull();
    expect(link!.city).toBe("Bengaluru");
    const dup = await signup(e);
    expect(dup.status).not.toBe(200);
    const weak = await signup(email(), "short");
    expect(weak.status).not.toBe(200);
    await prisma.user.delete({ where: { email: e } });
    await prisma.evalUser.deleteMany({ where: { managedSub: baUser.id } });
  });
});

describe("onboarding completion", () => {
  it("starts false on signup and flips to true on the first profile save", async () => {
    const e = email();
    expect((await signup(e)).status).toBe(200);
    const cookie = sessionCookie(await authPOST(baReq("/api/auth/sign-in/email", { email: e, password: "correct-horse-9" })));
    const before = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie } }))).json()) as {
      profile: { onboarded: boolean };
    };
    expect(before.profile.onboarded).toBe(false);
    const patched = await profilePATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ city: "Pune", diet: "veg", allergens: [] }),
      }),
    );
    expect(patched.status).toBe(200);
    const after = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie } }))).json()) as {
      profile: { onboarded: boolean; city: string };
    };
    expect(after.profile.onboarded).toBe(true);
    expect(after.profile.city).toBe("Pune");
    const baUser = await prisma.user.findUniqueOrThrow({ where: { email: e } });
    await prisma.user.delete({ where: { email: e } });
    await prisma.evalUser.deleteMany({ where: { managedSub: baUser.id } });
  });
});

describe("better-auth login, session, logout", () => {
  it("signs in with cookies, maps to the commerce identity, and logs out", async () => {
    const e = email();
    expect((await signup(e)).status).toBe(200);
    const login = await authPOST(baReq("/api/auth/sign-in/email", { email: e, password: "correct-horse-9" }));
    expect(login.status).toBe(200);
    const cookie = sessionCookie(login);
    const me = await authGET(baReq("/api/auth/get-session", undefined, cookie));
    expect(me.status).toBe(200);
    // Cookie session resolves to the same EvalUser for app routes.
    const who = await resolveAppUser(new Request("http://localhost/api/cart", { headers: { cookie } }));
    expect(isAuthError(who)).toBe(false);
    if (!isAuthError(who)) expect(who.kind).toBe("managed");
    const cart = await cartGET(new Request("http://localhost/api/cart", { headers: { cookie } }));
    expect(cart.status).toBe(200);
    // Profile round-trips over the cookie session.
    const patched = await profilePATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ city: "Pune", diet: "jain", budget: 700 }),
      }),
    );
    expect(patched.status).toBe(200);
    const got = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie } }))).json()) as {
      profile: { city: string; diet: string; budget: number };
    };
    expect(got.profile).toMatchObject({ city: "Pune", diet: "jain", budget: 700 });
    // Wrong password fails; logout kills the session.
    const bad = await authPOST(baReq("/api/auth/sign-in/email", { email: e, password: "nope-nope-nope" }));
    expect(bad.status).not.toBe(200);
    const out = await authPOST(baReq("/api/auth/sign-out", {}, cookie));
    expect(out.status).toBe(200);
    const after = await authGET(baReq("/api/auth/get-session", undefined, cookie));
    // better-auth answers 200 + null body when the session is gone.
    const afterBody = (await after.text()).trim();
    expect(after.status !== 200 || afterBody === "null" || afterBody === "").toBe(true);
    const baUser = await prisma.user.findUniqueOrThrow({ where: { email: e } });
    await prisma.user.delete({ where: { email: e } });
    await prisma.evalUser.deleteMany({ where: { managedSub: baUser.id } });
  });

  it("keeps two accounts isolated", async () => {
    const eA = email();
    const eB = email();
    expect((await signup(eA)).status).toBe(200);
    expect((await signup(eB)).status).toBe(200);
    const cA = sessionCookie(await authPOST(baReq("/api/auth/sign-in/email", { email: eA, password: "correct-horse-9" })));
    const cB = sessionCookie(await authPOST(baReq("/api/auth/sign-in/email", { email: eB, password: "correct-horse-9" })));
    const idA = await resolveAppUser(new Request("http://localhost/x", { headers: { cookie: cA } }));
    const idB = await resolveAppUser(new Request("http://localhost/x", { headers: { cookie: cB } }));
    expect(isAuthError(idA) || isAuthError(idB)).toBe(false);
    if (!isAuthError(idA) && !isAuthError(idB)) expect(idA.userId).not.toBe(idB.userId);
    const pA = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie: cA } }))).json()) as {
      profile: { city: string };
    };
    const pB = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie: cB } }))).json()) as {
      profile: { city: string };
    };
    expect(pA.profile.city).toBe("Bengaluru"); // A keeps her own defaults; B unaffected
    expect(pB.profile.city).toBe("Bengaluru");
    const patchA = await profilePATCH(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json", cookie: cA },
        body: JSON.stringify({ city: "Pune" }),
      }),
    );
    expect(patchA.status).toBe(200);
    const pBAfter = (await (await profileGET(new Request("http://localhost/api/profile", { headers: { cookie: cB } }))).json()) as {
      profile: { city: string };
    };
    expect(pBAfter.profile.city).toBe("Bengaluru"); // B unaffected by A's edit
    for (const e of [eA, eB]) {
      const baUser = await prisma.user.findUniqueOrThrow({ where: { email: e } });
      await prisma.user.delete({ where: { email: e } });
      await prisma.evalUser.deleteMany({ where: { managedSub: baUser.id } });
    }
  });

  it("leaves the eval-token contract untouched", async () => {
    const { issueEvalToken } = await import("../lib/auth-tokens");
    const r = await issueEvalToken({ diet: "veg", allergens: [], city: "Mumbai", budget: 500 });
    expect(isAuthError(r)).toBe(false);
    if (!isAuthError(r)) {
      const ident = await resolveBearer(
        new Request("http://localhost/mcp", { headers: { authorization: `Bearer ${r.token}` } }),
      );
      expect(isAuthError(ident)).toBe(false);
      await prisma.evalUser.delete({ where: { id: r.userId } });
    }
  });
});
