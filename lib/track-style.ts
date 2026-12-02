import type { Track } from "./types";

/** Track colours (UiUx.md §2). Full class names so Tailwind can see them. */
export const TRACK_STYLE: Record<Track, { bar: string; badge: string; text: string; fill: string }> = {
  DSA: { bar: "bg-dsa", badge: "border-dsa bg-dsa/10 text-dsa", text: "text-dsa", fill: "bg-dsa" },
  HLD: { bar: "bg-hld", badge: "border-hld bg-hld/10 text-hld", text: "text-hld", fill: "bg-hld" },
  LLD: { bar: "bg-lld", badge: "border-lld bg-lld/10 text-lld", text: "text-lld", fill: "bg-lld" },
  WEBDEV: { bar: "bg-web", badge: "border-web bg-web/10 text-web", text: "text-web", fill: "bg-web" },
  AI: { bar: "bg-ai", badge: "border-ai bg-ai/10 text-ai", text: "text-ai", fill: "bg-ai" },
  CAREER: { bar: "bg-career", badge: "border-career bg-career/10 text-career", text: "text-career", fill: "bg-career" },
};

export const REVIEW_STYLE = {
  bar: "bg-rematch",
  badge: "border-rematch bg-rematch/10 text-rematch",
  text: "text-rematch",
  fill: "bg-rematch",
};

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Attempt results: green / yellow / amber (never red, UiUx §1). */
export const RESULT_STYLE: Record<"CLEAN" | "HINTED" | "FAILED", string> = {
  CLEAN: "border-dsa bg-dsa/10 text-dsa",
  HINTED: "border-coin bg-coin/10 text-coin",
  FAILED: "border-rematch bg-rematch/10 text-rematch",
};
