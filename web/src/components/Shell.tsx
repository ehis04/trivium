"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { useLoad, useOnline } from "@/lib/hooks";
import { FALLBACK_ROLES } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import { MOBILE_NAV, NAV, ROLE_PICKS, isActive } from "@/lib/nav";
import { teamLink } from "@/lib/selection";
import { useStored } from "@/lib/store";
import type { RoleKey } from "@/lib/types";
import { ROLE_ORDER } from "@/lib/words";
import { BrandMark, Icon } from "./Icons";
import { Browser } from "./Browser";
import { Ticker } from "./Ticker";
import { Flag } from "./Flag";

function RoleSelect({ id }: { id: string }) {
  const { role, setRole } = useRole();
  return (
    <select id={id} aria-label="View as" value={role} onChange={(e) => setRole(e.target.value as RoleKey)}>
      {ROLE_ORDER.map((r) => <option key={r} value={r}>{FALLBACK_ROLES.find((x) => x.role === r)?.label}</option>)}
    </select>
  );
}

function DrawerNav({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname() ?? "/";
  const { role } = useRole();
  const picks = ROLE_PICKS[role] ?? [];
  const groups = ["Explore", "Tools", "Learn"] as const;
  return (
    <>
      {groups.map((g) => (
        <nav key={g} className="navgroup" aria-label={g}>
          <h2>{g}</h2>
          {NAV.filter((n) => n.group === g).map((n) => (
            <Link key={n.key} href={n.href} className="navlink" aria-current={isActive(pathname, n.href) ? "page" : undefined} onClick={onNavigate}>
              <Icon name={n.icon} size={20} />
              <span>{n.label}</span>
              {picks.includes(n.key) && <span className="tag" title="Suggested for your role"><span className="visually-hidden">Suggested for you</span></span>}
            </Link>
          ))}
        </nav>
      ))}
    </>
  );
}

const BLURB: Record<string, string> = {
  matchup: "Any two teams on one pitch, with what-if controls", pitch: "A team's shape, match by match", graphs: "Scatter maps, rankings and heat tables",
  compare: "Up to four teams side by side", ask: "Questions in plain English", how: "The question, the tests, what failed and the limits", methods: "What each measure is and how well it repeats", tables: "Open and download every public table",
};
const MENUS: Record<string, string[]> = { Tools: ["matchup", "pitch", "graphs", "compare", "ask"], Learn: ["how", "methods", "tables"] };

function PrimaryNav() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState<string | null>(null);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(null); }
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);
  const featured = ["Spain", "Argentina", "Morocco", "England"];
  const item = (key: string) => {
    const n = NAV.find((x) => x.key === key) ?? { key, label: "Compare", href: "/compare/", icon: "teams" as const };
    return (
      <Link key={key} href={n.href} className="menu-item" onClick={() => setOpen(null)}>
        <span className="ico"><Icon name={n.icon} size={20} /></span><span><strong>{n.label}</strong><small>{BLURB[key]}</small></span>
      </Link>
    );
  };
  const link = (label: string, href: string) => <Link className="navbtn" href={href} aria-current={isActive(pathname, href) ? "page" : undefined}>{label}</Link>;
  const menu = (label: string) => (
    <button className="navbtn" aria-expanded={open === label} aria-haspopup="true" onClick={() => setOpen(open === label ? null : label)}
            aria-current={MENUS[label].some((k) => pathname.startsWith(`/${k}/`)) ? "page" : undefined}>{label} <Icon name="down" size={14} /></button>
  );
  return (
    <nav className="primary" aria-label="Primary" ref={box}>
      {link("Home", "/")}{link("Teams", "/teams/")}{link("Matches", "/matches/")}{menu("Tools")}{link("Tournaments", "/tournaments/")}{menu("Learn")}
      {open && (
        <div className="menu">
          <div><h2>{open}</h2>{MENUS[open].map(item)}</div>
          <div><h2>World Cup 2022 teams</h2>{featured.map((t) => <Link key={t} className="menu-item" href={teamLink("senior", "senior_men_wc2022", t)} onClick={() => setOpen(null)}><Flag team={t} /><strong>{t}</strong></Link>)}</div>
        </div>
      )}
    </nav>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const teams = useLoad(open ? "all-teams" : null, () => api.teams());
  const tours = useLoad(open ? "tournaments" : null, () => api.tournaments());
  const label = useMemo(() => new Map((tours.data ?? []).map((t) => [t.tournament, t.label])), [tours.data]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return (teams.data ?? []).filter((t) => t.team.toLowerCase().includes(s)).slice(0, 8);
  }, [q, teams.data]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const go = (i: number) => {
    const t = results[i];
    if (!t) return;
    setOpen(false);
    setQ("");
    router.push(teamLink(t.level, t.tournament, t.team));
  };
  const expanded = open && q.trim().length > 0;
  return (
    <div className="search" ref={box} role="search">
      <Icon name="search" size={18} />
      <input
        role="combobox" aria-expanded={expanded} aria-controls={listId} aria-autocomplete="list" aria-label="Search a team"
        aria-activedescendant={expanded && results[active] ? `${listId}-${active}` : undefined}
        placeholder="Search a team" value={q} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); go(active); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <ul id={listId} role="listbox" aria-label="Matching teams" hidden={!expanded}>
        {results.map((t, i) => (
          <li key={`${t.level}-${t.tournament}-${t.team}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
            <Link href={teamLink(t.level, t.tournament, t.team)} onClick={() => { setOpen(false); setQ(""); }} tabIndex={-1}>
              <Flag team={t.team} />
              <strong>{t.team}</strong>
              <small>{label.get(t.tournament) ?? t.tournament}</small>
            </Link>
          </li>
        ))}
        {expanded && results.length === 0 && !teams.loading && <li role="presentation" className="small" style={{ padding: 12 }}>No team found</li>}
      </ul>
    </div>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-in">
        <div className="stack">
          <span className="brand"><BrandMark size={28} /> Trivium</span>
          <p>Tactical profiles for national teams. Trivium describes how a team plays, what to do against it, and whether a result was earned by the play. It is not a results predictor.</p>
          <p>Every figure is at team and tournament level. No player is named or profiled.</p>
        </div>
        <div>
          <h2>Explore</h2>
          <Link href="/teams/">Teams</Link><Link href="/matches/">Matches</Link><Link href="/tournaments/">Tournaments</Link><Link href="/ask/">Ask</Link>
        </div>
        <div>
          <h2>Tools</h2>
          <Link href="/matchup/">Matchup lab</Link><Link href="/pitch/">Pitch view</Link><Link href="/graphs/">Graphs</Link><Link href="/compare/">Compare two teams</Link>
        </div>
        <div>
          <h2>About</h2>
          <Link href="/how/">How it was built</Link><Link href="/methods/">Methods and limits</Link><Link href="/tables/">Download the tables</Link><Link href="/privacy/">Privacy</Link><Link href="/credits/">Data and photo credits</Link>
        </div>
        <p className="legal">
          Senior tournament figures come from public sources: open event data, published match reports and public rating tables, each listed on the credits
          page. Every score is measured against the other teams of the same tournament.
        </p>
      </div>
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const online = useOnline();
  const [drawer, setDrawer] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  const closed = useStored("trivium.rail") === "closed";
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (drawer) setDrawer(false);
  }
  const section = pathname.split("/")[1] || "home";
  return (
    <div className="app" data-rail={closed ? "closed" : "open"}>
      <a className="skip" href="#main">Skip to content</a>
      <Ticker />
      <header className="topbar">
        <button className="iconbtn menu-btn" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
        <Link className="brand" href="/" aria-label="Trivium home"><BrandMark size={30} /><span className="bname">Trivium</span></Link>
        <PrimaryNav />
        <GlobalSearch />
        <div className="rolepick"><RoleSelect id="role-top" /></div>
      </header>
      {!online && <div role="status" className="banner warn" style={{ borderRadius: 0 }}>You are offline. Pages you opened before still work; new ones need a connection.</div>}
      <div className="frame">
        <Browser />
        <main id="main" tabIndex={-1} data-section={section}>{children}</main>
      </div>
      <Footer />
      <nav className="bottomnav" aria-label="Main">
        {MOBILE_NAV.map((k) => {
          const n = NAV.find((x) => x.key === k)!;
          return <Link key={k} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}><Icon name={n.icon} size={22} />{n.label.replace(" lab", "")}</Link>;
        })}
      </nav>
      {drawer && (
        <>
          <div className="drawer-back" onClick={() => setDrawer(false)} />
          <div className="drawer" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="row between">
              <Link className="brand" href="/"><BrandMark size={30} /> Trivium</Link>
              <button className="iconbtn" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="close" /></button>
            </div>
            <DrawerNav onNavigate={() => setDrawer(false)} />
          </div>
        </>
      )}
    </div>
  );
}
