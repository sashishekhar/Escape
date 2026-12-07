/** Standard shape returned by every mutation (project rule). */
/**
 * `code: "AUTH"` marks a failure that a retry after logging in again would fix (the offline outbox keeps those).
 * `code: "DEMO_EXPIRED"`: the demo session is over; its workspace is gone, so retrying can't help.
 */
export type ActionResult<T = undefined> = { success: true; data?: T } | { success: false; error: string; code?: "AUTH" | "DEMO_EXPIRED" };
