"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AccountError, createAccount, logIn, revokeSession } from "@/lib/accounts";
import { LEGACY_SESSION_COOKIE, SESSION_COOKIE, accountStorageNamespace, safeNextPath, sessionCookieOptions } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { todayIST } from "@/lib/dates";
import { DEMO_COOKIE, DEMO_NS_COOKIE } from "@/lib/demo/token";
import { PASSWORD_MAX } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { authSecret } from "@/lib/rate-limit";
import { ACCOUNT_NS_COOKIE } from "@/lib/storage-key";

/**
 * Sign up, log in and log out. These run before there's an identity (or end it), so they're the only
 * actions that don't start with actionScope(). Server Actions: Next.js checks the Origin header (CSRF),
 * and the session cookie is HttpOnly + SameSite=Lax.
 */

export type AuthState = { error?: string; email?: string; name?: string };

const email = z.email("Enter a valid email.").max(254);
const password = z.string().min(1, "Enter your password.").max(PASSWORD_MAX);

/** One identity per browser: a signed-in account ends any demo here, and the old password cookie goes. */
async function startSession(token: string, userId: string) {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  jar.delete(DEMO_NS_COOKIE);
  jar.delete(LEGACY_SESSION_COOKIE);
  jar.set(SESSION_COOKIE, token, sessionCookieOptions());
  // Not secret, readable by the page: keeps this account's offline queue and timers apart on a shared device
  jar.set(ACCOUNT_NS_COOKIE, accountStorageNamespace(userId, authSecret()), { ...sessionCookieOptions(), httpOnly: false });
}

function message(e: unknown, fallback: string): string {
  if (e instanceof AccountError) return e.message;
  console.error(JSON.stringify({ event: "auth.error", name: e instanceof Error ? e.name : "unknown" }));
  return fallback;
}

const signupSchema = z.object({ email, password, name: z.string().trim().max(60).optional() });

export async function signup(_prev: AuthState, form: FormData): Promise<AuthState> {
  const raw = { email: String(form.get("email") ?? ""), password: String(form.get("password") ?? ""), name: String(form.get("name") ?? "") };
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: raw.email, name: raw.name };
  try {
    const { token, account } = await createAccount(prisma, { ...parsed.data, ip: await clientIp(), secret: authSecret(), today: todayIST() });
    await startSession(token, account.userId);
  } catch (e) {
    return { error: message(e, "Could not create the account. Try again."), email: raw.email, name: raw.name };
  }
  // New accounts pick how they want to study first
  redirect("/onboarding");
}

const loginSchema = z.object({ email, password });

export async function login(_prev: AuthState, form: FormData): Promise<AuthState> {
  const raw = { email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: raw.email };
  try {
    const { token, userId } = await logIn(prisma, { ...parsed.data, ip: await clientIp(), secret: authSecret() });
    await startSession(token, userId);
  } catch (e) {
    return { error: message(e, "Could not log in. Try again."), email: raw.email };
  }
  redirect(safeNextPath(form.get("next")));
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  await revokeSession(prisma, jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
  jar.delete(ACCOUNT_NS_COOKIE);
  redirect("/login");
}
