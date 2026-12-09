"use client";

import { useEffect } from "react";

/**
 * On the login screen nobody is signed in: drop the service worker's cached pages (public/sw.js), so an
 * offline visit on a shared device can never show the previous account's pages to the next one.
 */
export function ClearOfflinePages() {
  useEffect(() => {
    if (typeof caches === "undefined") return;
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("escape-pages")).map((k) => caches.delete(k))))
      .catch(() => {});
  }, []);
  return null;
}
