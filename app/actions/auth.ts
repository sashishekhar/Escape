"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_DAYS, checkPassword, createSession, safeNextPath } from "@/lib/auth";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const password = process.env.APP_PASSWORD;
  if (!password) return { error: "APP_PASSWORD isn't configured on the server." };

  if (!checkPassword(String(form.get("password") ?? ""), password)) {
    // Slow down guessing; one user, so a fixed delay is enough
    await new Promise((r) => setTimeout(r, 800));
    return { error: "Wrong password." };
  }

  (await cookies()).set(SESSION_COOKIE, createSession(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect(safeNextPath(form.get("next")));
}
