"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useOnline } from "@/lib/hooks";
import { useRole } from "@/lib/role-context";
import { ROLE_ORDER, NAV_LABEL, NAV_PATH } from "@/lib/words";
import { FALLBACK_ROLES } from "@/lib/roles";
import type { RoleKey } from "@/lib/types";

export function Shell({ children }: { children: ReactNode }) {
  const { role, view, setRole, chosen } = useRole();
  const pathname = usePathname() ?? "/";
  const online = useOnline();
  const showNav = chosen && pathname !== "/";
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <Link className="brand" href="/">Trivium</Link>
        <span className="spacer" />
        <label className="rolepick">
          <span>View as</span>
          <select aria-label="View as" value={role} onChange={(e) => setRole(e.target.value as RoleKey)}>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>{FALLBACK_ROLES.find((x) => x.role === r)?.label}</option>
            ))}
          </select>
        </label>
      </header>
      {!online && (
        <div role="status" className="banner warn" style={{ borderRadius: 0 }}>
          You are offline. Pages you opened before still work; new ones need a connection.
        </div>
      )}
      <main id="main" tabIndex={-1}>{children}</main>
      {showNav && (
        <nav className="bottomnav" aria-label="Main">
          {view.navigation.map((key) => {
            const href = NAV_PATH[key] ?? "/";
            const current = pathname === href || pathname.startsWith(href);
            return (
              <Link key={key} href={href} aria-current={current ? "page" : undefined}>{NAV_LABEL[key] ?? key}</Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
