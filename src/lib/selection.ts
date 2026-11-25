"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { Level, TournamentRow } from "./types";

/** Page state kept in the address, so a view can be shared and reloaded. */
export function useQueryState() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = (key: string) => params.get(key) ?? "";
  const set = useCallback((updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  }, [pathname, router]);
  return { get, set };
}

export const LEVEL_LABEL: Record<Level, string> = { senior: "Senior", u17: "U-17" };

export function asLevel(value: string): Level {
  return value === "u17" ? "u17" : "senior";
}

/** Newest tournament of a level first. */
export function tournamentsOf(rows: TournamentRow[] | null, level: Level): TournamentRow[] {
  return (rows ?? []).filter((t) => t.level === level).sort((a, b) => (b.last_match ?? "").localeCompare(a.last_match ?? ""));
}

export function teamLink(level: string, tournament: string, team: string): string {
  const p = new URLSearchParams({ level, tournament, team });
  return `/team/?${p.toString()}`;
}

export function matchLink(level: string, tournament: string, id: number): string {
  const p = new URLSearchParams({ level, tournament, id: String(id) });
  return `/match/?${p.toString()}`;
}
