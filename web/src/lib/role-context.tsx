"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import { DEFAULT_ROLE, FALLBACK_ROLES, ROLE_STORAGE_KEY, isRole, roleView } from "./roles";
import { useHydrated, useStored, writeStored } from "./store";
import type { RoleKey, RoleView } from "./types";

interface RoleState {
  role: RoleKey;
  view: RoleView;
  chosen: boolean;
  ready: boolean;
  setRole: (role: RoleKey) => void;
}

const Context = createContext<RoleState | null>(null);

export function RoleProvider({ children }: { children: ReactNode }) {
  const stored = useStored(ROLE_STORAGE_KEY);
  const ready = useHydrated();
  const [fetched, setFetched] = useState<RoleView[] | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("role");
    if (isRole(fromUrl)) writeStored(ROLE_STORAGE_KEY, fromUrl);
    let live = true;
    api.roles().then((r) => live && setFetched(r)).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const setRole = useCallback((next: RoleKey) => writeStored(ROLE_STORAGE_KEY, next), []);
  const chosen = isRole(stored);
  const role: RoleKey = isRole(stored) ? stored : DEFAULT_ROLE;

  const value = useMemo<RoleState>(
    () => ({ role, view: roleView(role, fetched ?? FALLBACK_ROLES), chosen, ready, setRole }),
    [role, fetched, chosen, ready, setRole],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useRole(): RoleState {
  const value = useContext(Context);
  if (!value) throw new Error("useRole needs a RoleProvider");
  return value;
}
