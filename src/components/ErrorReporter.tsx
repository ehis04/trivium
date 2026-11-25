"use client";

import { useEffect } from "react";
import { API_URL } from "@/lib/api";

const MAX_REPORTS = 5;

/** Sends a short note to the service when the app hits an unexpected error, so a failure shows up in the alerts. */
export function ErrorReporter() {
  useEffect(() => {
    let sent = 0;
    const report = (where: string, message: string) => {
      if (sent >= MAX_REPORTS || !navigator.onLine) return;
      sent += 1;
      void fetch(`${API_URL}/client-error`, {
        method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
        body: JSON.stringify({ where, message: message.slice(0, 300) }),
      }).catch(() => undefined);
    };
    const onError = (e: ErrorEvent) => report("error", e.message || "unknown error");
    const onRejection = (e: PromiseRejectionEvent) => report("promise", String((e.reason as Error)?.message ?? e.reason));
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
