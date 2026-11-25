"use client";

import { useCallback, useMemo } from "react";
import { useStored, writeStored } from "./store";

const KEY = "trivium.followed";

export interface Followed {
  level: string;
  tournament: string;
  team: string;
}

function parse(text: string | null): Followed[] {
  try {
    const parsed = JSON.parse(text ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const sameTeam = (a: Followed, b: Followed) =>
  a.level === b.level && a.tournament === b.tournament && a.team === b.team;

/** Followed teams, kept on the device only. */
export function useFollowed() {
  const text = useStored(KEY);
  const list = useMemo(() => parse(text), [text]);
  const toggle = useCallback((team: Followed) => {
    const current = parse(window.localStorage.getItem(KEY));
    const next = current.some((t) => sameTeam(t, team)) ? current.filter((t) => !sameTeam(t, team)) : [...current, team];
    writeStored(KEY, JSON.stringify(next));
  }, []);
  const isFollowed = useCallback((team: Followed) => list.some((t) => sameTeam(t, team)), [list]);
  return { list, toggle, isFollowed };
}
