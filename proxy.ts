import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { DEMO_COOKIE, DEMO_NS_COOKIE, isWellFormedToken } from "@/lib/demo/token";
import { demoEnabled, pickIdentity } from "@/lib/identity-rule";

/** Walkthroughs of the owner's own projects: not part of the demo (lib/demo/starter.ts isPersonalSeed). */
const OWNER_ONLY_PAGE = /^\/learn\/[\w-]*walkthrough[\w-]*$/;

/**
 * Optimistic gate in front of every page except the login and demo screens, the cron routes and
 * static assets. Cheap checks only (no database): the real checks run server-side in lib/identity.ts
 * for every page, action and route, so this is never the only line of defense.
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  const authOn = !!password || process.env.NODE_ENV === "production";
  const ownerValid = authOn && verifySession(request.cookies.get(SESSION_COOKIE)?.value, password);
  const demoToken = request.cookies.get(DEMO_COOKIE)?.value;
  const kind = pickIdentity({ authOn, ownerValid, hasDemoCookie: demoToken !== undefined, demoOn: demoEnabled() });
  const isAction = request.method === "POST" && request.headers.has("next-action");

  if (kind === "owner") {
    const res = NextResponse.next();
    // Owner wins; drop a leftover demo cookie so the two never coexist in this browser
    if (ownerValid && demoToken !== undefined) {
      res.cookies.delete(DEMO_COOKIE);
      res.cookies.delete(DEMO_NS_COOKIE);
    }
    return res;
  }

  if (kind === "demo") {
    // Server Actions answer for themselves (code DEMO_EXPIRED), so the page can say the demo ended
    if (isAction) return NextResponse.next();
    if (!isWellFormedToken(demoToken)) return NextResponse.redirect(new URL("/demo/ended", request.url));
    if (OWNER_ONLY_PAGE.test(request.nextUrl.pathname)) return NextResponse.redirect(new URL("/library", request.url));
    const res = NextResponse.next();
    // Read by public/sw.js: demo pages are never kept in the offline cache
    res.headers.set("x-escape-demo", "1");
    return res;
  }

  // Server Actions check the session themselves and answer "Session expired" (code AUTH), which the
  // log sheet shows as "log in again". A redirect here would surface as a network error instead,
  // and a log would be queued as if offline.
  if (isAction) return NextResponse.next();

  const login = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/((?!login|demo|api/cron|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icon-|apple-touch-icon).*)",
  ],
};
