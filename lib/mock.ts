/**
 * Mock interviews (roadmap-v1 §1.4) are logged as ordinary attempts whose note starts with this tag,
 * so no schema change is needed. The tag keeps them out of estimate calibration and lets Stats count them.
 */
export const MOCK_TAG = "[Mock]";

export const isMockNote = (note: string | null | undefined) => !!note?.startsWith(MOCK_TAG);

export function mockNote(note: string | null | undefined): string {
  const rest = note?.trim();
  return rest ? `${MOCK_TAG} ${rest}` : MOCK_TAG;
}
