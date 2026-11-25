"use client";

import { useEffect } from "react";

/** Registers the service worker that keeps the app shell and the data answers for offline use. */
export function RegisterWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}
