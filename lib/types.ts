// Mirrors the Prisma enums so pure logic in lib/ stays independent of the generated client.
export type Track = "DSA" | "HLD" | "LLD" | "WEBDEV" | "AI" | "CAREER";
export type Mode = "COMMUTE" | "DESK";
export type Result = "CLEAN" | "HINTED" | "FAILED";
export type ItemStatus = "TODO" | "DONE" | "SKIPPED";

export const TRACK_LABEL: Record<Track, string> = {
  DSA: "DSA",
  HLD: "HLD",
  LLD: "LLD",
  WEBDEV: "WebDev",
  AI: "AI",
  CAREER: "Career",
};

/** Item kinds read or practised in the app (lib/problems.ts, lib/guides.ts), not plain links */
export const STUDY_KIND = "STUDY"; // DSA worked solution, read on the commute
export const EXERCISE_KIND = "EXERCISE"; // JS exercise, weekday WebDev desk slot
export const CHEATSHEET_KIND = "CHEATSHEET"; // WebDev interview cheat sheet, commute
export const READ_KIND = "READ"; // project code walkthrough part, commute
export const REVISE_KIND = "REVISE"; // DSA pattern revision at the desk, before that pattern's problems
export const PROBLEM_KIND = "PROBLEM"; // a DSA problem you solve (seeded or added by you)
export const PAPER_KIND = "PAPER"; // AI: a research paper, read on the commute
export const BUILD_KIND = "BUILD"; // AI: one part of a hands-on build at the desk

/** What each item kind is called on screen (Library, Study) */
export const KIND_LABEL: Record<string, string> = {
  PROBLEM: "Problem",
  REVISE: "Revision",
  WATCH: "Video",
  STUDY: "Worked solution",
  RECALL: "Recall",
  IMPLEMENT: "Implement",
  CONCEPT: "Concept",
  CHEATSHEET: "Cheat sheet",
  READ: "Reading",
  PAPER: "Paper",
  BUILD: "Build",
  EXERCISE: "JS exercise",
  WALKTHROUGH: "Project task",
  HANDS_ON: "Hands-on",
  MOCK_WATCH: "Mock to watch",
  TASK: "Task",
};
