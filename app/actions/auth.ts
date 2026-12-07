"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_DAYS, checkPassword, createSession, safeNextPath } from "@/lib/auth";
import { DEMO_COOKIE, DEMO_NS_COOKIE } from "@/lib/demo/token";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const password = process.env.APP_PASSWORD;
  if (!password) return { error: "APP_PASSWORD isn't configured on the server." };

  if (!checkPassword(String(form.get("password") ?? ""), password)) {
    // Slow down guessing; one user, so a fixed delay is enough
    await new Promise((r) => setTimeout(r, 800));
    return { error: "Wrong password." };
  }

  const jar = await cookies();
  // One identity per browser: logging in as the owner ends any demo cookie here
  jar.delete(DEMO_COOKIE);
  jar.delete(DEMO_NS_COOKIE);
  jar.set(SESSION_COOKIE, createSession(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(safeNextPath(form.get("next")));
}
