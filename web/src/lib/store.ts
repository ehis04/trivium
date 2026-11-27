"use client";

import { useSyncExternalStore } from "react";
import { mirrorToPreferences } from "./native";

const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

/** The saved text under a key (null when none). Server render and first hydration see null. */
export function useStored(key: string): string | null {
  return useSyncExternalStore(subscribe, () => window.localStorage.getItem(key), () => null);
}

export function writeStored(key: string, value: string): void {
  window.localStorage.setItem(key, value);
  void mirrorToPreferences(key, value);
  listeners.forEach((l) => l());
}

/** Tell readers the saved values changed (after saved choices are restored in the phone app). */
export function notifyStored(): void {
  listeners.forEach((l) => l());
}

/** False while rendering on the server and during hydration, true afterwards. */
export function useHydrated(): boolean {
  return useSyncExternalStore(() => () => undefined, () => true, () => false);
}

/** Whether a media query matches. False on the server and during hydration. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (callback) => { const m = window.matchMedia(query); m.addEventListener("change", callback); return () => m.removeEventListener("change", callback); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
