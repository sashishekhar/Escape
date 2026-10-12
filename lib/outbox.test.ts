import { describe, expect, it } from "vitest";
import {
  OUTBOX_KEY,
  enqueue,
  flashcardLog,
  pendingIds,
  readOutbox,
  replayDate,
  replayOutcome,
  writeOutbox,
  type KeyValue,
  type OutboxLog,
} from "./outbox";

function memory(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

const log = (over: Partial<OutboxLog> = {}): OutboxLog => ({
  clientId: crypto.randomUUID(),
  itemId: "item-1",
  result: "CLEAN",
  minutes: 20,
  confidence: 3,
  doneOn: "2026-10-15",
  ...over,
});

describe("outbox storage", () => {
  it("round-trips logs", () => {
    const s = memory();
    const logs = [log(), log({ itemId: undefined, reviewId: "rev-1" })];
    writeOutbox(s, logs);
    expect(readOutbox(s)).toEqual(logs);
  });

  it("survives missing, corrupt or foreign data", () => {
    expect(readOutbox(null)).toEqual([]);
    const s = memory();
    expect(readOutbox(s)).toEqual([]);
    s.map.set(OUTBOX_KEY, "{not json");
    expect(readOutbox(s)).toEqual([]);
    s.map.set(OUTBOX_KEY, JSON.stringify([{ hello: 1 }, log()]));
    expect(readOutbox(s)).toHaveLength(1);
  });

  it("keeps one log per card, latest tap wins", () => {
    const first = log({ result: "FAILED" });
    const second = log({ result: "CLEAN" });
    const other = log({ itemId: "item-2" });
    const q = enqueue(enqueue(enqueue([], first), other), second);
    expect(q).toHaveLength(2);
    expect(q.find((l) => l.itemId === "item-1")?.result).toBe("CLEAN");
    expect(pendingIds(q)).toEqual(new Set(["item-1", "item-2"]));
  });
});

describe("replay", () => {
  it("keeps the original day for recent offline logs only", () => {
    expect(replayDate(undefined, "2026-10-16")).toBe("2026-10-16");
    expect(replayDate("2026-10-15", "2026-10-16")).toBe("2026-10-15");
    expect(replayDate("2026-10-13", "2026-10-16")).toBe("2026-10-13");
    expect(replayDate("2026-10-12", "2026-10-16")).toBe("2026-10-16");
    expect(replayDate("2026-10-17", "2026-10-16")).toBe("2026-10-16");
  });

  it("keeps logs that can still succeed and drops ones that can't", () => {
    expect(replayOutcome("network-error")).toBe("keep");
    expect(replayOutcome({ success: true })).toBe("sent");
    expect(replayOutcome({ success: false, code: "AUTH" })).toBe("keep");
    expect(replayOutcome({ success: false })).toBe("drop");
  });

  it("maps flashcard swipes to review logs", () => {
    expect(flashcardLog("r", true)).toEqual({ reviewId: "r", result: "CLEAN", confidence: 4, minutes: 3 });
    expect(flashcardLog("r", false)).toMatchObject({ result: "HINTED", confidence: 2 });
  });
});
