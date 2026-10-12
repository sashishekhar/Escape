/**
 * An item's link: in-app reading pages (/problems/…, /learn/…) open in place, everything else
 * (LeetCode, YouTube, articles) in a new tab.
 *
 * In-app pages use a plain link, not next/link: a full page load goes through the service worker,
 * which serves the cached copy offline. Today pre-caches the pages on its list (public/sw.js), so
 * they open on the commute even without a signal. Client-side navigation would bypass that cache.
 */
export function ItemLink({ href, className, children, ...rest }: { href: string; className?: string; children: React.ReactNode; "aria-label"?: string }) {
  if (isInApp(href)) {
    return (
      <a href={href} className={className} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className} {...rest}>
      {children}
    </a>
  );
}

export const isInApp = (href: string) => href.startsWith("/");

/** Asks the service worker to cache these in-app pages now, while there's a connection. */
export function precacheReading(urls: string[]) {
  const pages = [...new Set(urls.filter((u) => u.startsWith("/problems/") || u.startsWith("/learn/")))];
  if (!pages.length || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "precache", urls: pages })).catch(() => {});
}
