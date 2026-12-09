import { headers } from "next/headers";

/** Client IP as Vercel reports it (it overwrites these headers, so the client can't choose them). Used only hashed. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
