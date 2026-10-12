import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";

/** Single-user gate: everything except the login page, the cron route and static assets needs a session. */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password && process.env.NODE_ENV !== "production") return NextResponse.next();

  if (verifySession(request.cookies.get(SESSION_COOKIE)?.value, password)) return NextResponse.next();
  // Server Actions check the session themselves and answer "Session expired" (code AUTH), which the
  // log sheet shows as "log in again". A redirect here would surface as a network error instead,
  // and a log would be queued as if offline.
  if (request.method === "POST" && request.headers.has("next-action")) return NextResponse.next();

  const login = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/((?!login|api/cron|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icon-|apple-touch-icon).*)",
  ],
};
