"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { AccountError, changePassword as changeAccountPassword, deleteAccount as deleteAccountRows, revokeOtherSessions } from "@/lib/accounts";
import type { ActionResult } from "@/lib/action";
import { SESSION_COOKIE } from "@/lib/auth";
import { actionScope, failure, writeTx, type Scope } from "@/lib/identity";
import { PASSWORD_MAX } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_NS_COOKIE } from "@/lib/storage-key";

/** Account settings for the signed-in user (never a demo). */
async function accountScope(): Promise<(Scope & { account: NonNullable<Scope["account"]> }) | Extract<ActionResult, { success: false }>> {
  const scope = await actionScope();
  if ("success" in scope) return scope;
  if (scope.kind !== "user" || !scope.account) return { success: false, error: "Demos don't have an account." };
  return scope as Scope & { account: NonNullable<Scope["account"]> };
}

const fail = (e: unknown, fallback: string): Extract<ActionResult, { success: false }> =>
  e instanceof AccountError ? { success: false, error: e.message } : failure(e, fallback);

const passwordChange = z.object({ current: z.string().min(1).max(PASSWORD_MAX), next: z.string().min(1).max(PASSWORD_MAX) });

/** New password; every other browser is signed out. */
export async function changePassword(input: z.input<typeof passwordChange>): Promise<ActionResult> {
  const scope = await accountScope();
  if ("success" in scope) return scope;
  const parsed = passwordChange.safeParse(input);
  if (!parsed.success) return { success: false, error: "Fill in both passwords." };
  try {
    await changeAccountPassword(prisma, { userId: scope.account.userId, current: parsed.data.current, next: parsed.data.next, keepSessionId: scope.account.sessionId });
    return { success: true };
  } catch (e) {
    return fail(e, "Could not change the password");
  }
}

export async function logoutEverywhereElse(): Promise<ActionResult<{ count: number }>> {
  const scope = await accountScope();
  if ("success" in scope) return scope;
  try {
    return { success: true, data: { count: await revokeOtherSessions(prisma, scope.account.userId, scope.account.sessionId) } };
  } catch (e) {
    return fail(e, "Could not sign out the other devices");
  }
}

/** Deletes the account and all its data. Needs the password. */
export async function deleteAccount(password: string): Promise<ActionResult> {
  const scope = await accountScope();
  if ("success" in scope) return scope;
  if (typeof password !== "string" || !password || password.length > PASSWORD_MAX) return { success: false, error: "Enter your password." };
  try {
    await deleteAccountRows(prisma, { userId: scope.account.userId, password });
    const jar = await cookies();
    jar.delete(SESSION_COOKIE);
    jar.delete(ACCOUNT_NS_COOKIE);
    return { success: true };
  } catch (e) {
    return fail(e, "Could not delete the account");
  }
}

/** Opt in or out of the 07:00 IST morning brief (sent to the account's email). */
export async function setEmailBrief(on: boolean): Promise<ActionResult> {
  const scope = await accountScope();
  if ("success" in scope) return scope;
  if (typeof on !== "boolean") return { success: false, error: "Invalid choice" };
  try {
    await writeTx(scope, async (db) => {
      const { count } = await db.setting.updateMany({ data: { emailBrief: on } });
      if (!count) throw new Error("Settings not found");
    });
    revalidatePath("/account");
    return { success: true };
  } catch (e) {
    return fail(e, "Could not update");
  }
}
