import Link from "next/link";

/**
 * An item's link: in-app pages (Premium problem write-ups at /problems/…) open in place,
 * everything else (LeetCode, YouTube, articles) in a new tab.
 */
export function ItemLink({ href, className, children, ...rest }: { href: string; className?: string; children: React.ReactNode; "aria-label"?: string }) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className} {...rest}>
      {children}
    </a>
  );
}

export const isInApp = (href: string) => href.startsWith("/");
