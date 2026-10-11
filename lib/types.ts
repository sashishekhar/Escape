// Mirrors the Prisma enums so pure logic in lib/ stays independent of the generated client.
export type Track = "DSA" | "HLD" | "LLD" | "WEBDEV" | "CAREER";
export type Mode = "COMMUTE" | "DESK";
export type Result = "CLEAN" | "HINTED" | "FAILED";
export type ItemStatus = "TODO" | "DONE" | "SKIPPED";

export const TRACK_LABEL: Record<Track, string> = {
  DSA: "DSA",
  HLD: "HLD",
  LLD: "LLD",
  WEBDEV: "WebDev",
  CAREER: "Career",
};
