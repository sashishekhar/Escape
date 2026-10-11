/** Standard shape returned by every mutation (CLAUDE.md §4). */
export type ActionResult<T = undefined> = { success: true; data?: T } | { success: false; error: string };
