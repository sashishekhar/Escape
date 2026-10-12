"use client";

import { useRouter } from "next/navigation";

/** Back to wherever you came from (Today, Backlog, a mock), or Today when opened directly. */
export function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
      className="text-sm text-dim underline-offset-4 hover:underline print:hidden"
    >
      ◀ Back
    </button>
  );
}
