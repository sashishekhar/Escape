import { createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Demo bearer tokens. The browser holds the raw token in an HttpOnly cookie; the database only ever
 * holds its SHA-256, so a database leak can't be replayed as a session.
 */

export const DEMO_COOKIE = "escape_demo";
/**
 * Non-secret, readable by client JS: the session's public id, used only to namespace this demo's
 * localStorage (offline outbox, timers, mock in progress) away from any account's (lib/storage-key.ts).
 */
export const DEMO_NS_COOKIE = "escape_demo_ns";

/** 32 random bytes (256 bits) from the OS CSPRNG, base64url: always 43 characters. */
export function newDemoToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Cheap shape check (the proxy runs it without touching the database). */
export function isWellFormedToken(token: string | undefined | null): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function hashDemoToken(token: string): string {
  return createHash("sha256").update(`escape-demo-v1:${token}`).digest("hex");
}

/** Keyed hash of the client IP for the creation rate limit; the IP itself is never stored. */
export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(`escape-demo-ip:${ip}`).digest("base64url").slice(0, 32);
}

/** Public namespace id: random, unrelated to the token. */
export function newNamespace(): string {
  return randomBytes(9).toString("base64url");
}

export const isWellFormedNamespace = (ns: string | undefined | null): ns is string => typeof ns === "string" && /^[A-Za-z0-9_-]{12}$/.test(ns);
