/** Standard shape returned by every mutation (project rule). */
/** `code: "AUTH"` marks a failure that a retry after logging in again would fix (the offline outbox keeps those). */
export type ActionResult<T = undefined> = { success: true; data?: T } | { success: false; error: string; code?: "AUTH" };
