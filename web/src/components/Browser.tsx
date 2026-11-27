"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { teamLink, tournamentsOf } from "@/lib/selection";
import { useMedia, useStored, writeStored } from "@/lib/store";
import { Flag } from "./Flag";
import { Icon } from "./Icons";

const KEY = "trivium.browse";

function Panel() {
  const params = useSearchParams();
  const pathname = usePathname() ?? "/";
  const closed = useStored("trivium.rail") === "closed";
  const saved = useStored(KEY);
  const [query, setQuery] = useState("");
  const tours = useLoad("tournaments", () => api.tournaments());
  const list = [...tournamentsOf(tours.data, "senior"), ...tournamentsOf(tours.data, "u17")];
  const fromPage = params.get("tournament") ?? params.get("ta");
  const current = list.find((t) => t.tournament === saved) ?? list.find((t) => t.tournament === fromPage) ?? list.find((t) => t.tournament === "senior_men_wc2022") ?? list[0];
  const teams = useLoad(current ? `browse/${current.level}/${current.tournament}` : null, () => api.teams(current!.level, current!.tournament));
  const here = pathname.startsWith("/team/") ? params.get("team") : null;
  const rows = (teams.data ?? []).filter((t) => t.team.toLowerCase().includes(query.toLowerCase())).sort((a, b) => a.team.localeCompare(b.team));
  return (
    <div className="browser-panel">
      <div className="browser-head">
        <strong>Teams</strong>
        <button className="round" onClick={() => writeStored("trivium.rail", closed ? "open" : "closed")} aria-expanded={!closed} aria-label={closed ? "Open the team panel" : "Fold the team panel"}>
          <Icon name={closed ? "right" : "left"} size={18} />
        </button>
      </div>
      <div className="tools">
        <label className="visually-hidden" htmlFor="browse-tour">Tournament in the team panel</label>
        <select id="browse-tour" className="field" value={current?.tournament ?? ""} onChange={(e) => writeStored(KEY, e.target.value)}>
          {list.map((t) => <option key={t.tournament} value={t.tournament}>{t.label}</option>)}
        </select>
        <label className="visually-hidden" htmlFor="browse-q">Find in the team panel</label>
        <input id="browse-q" className="field" placeholder="Find a team" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <ul className="browser-list" tabIndex={0} aria-label="Teams in this tournament">
        {rows.map((t) => (
          <li key={t.team}>
            <Link href={teamLink(t.level, t.tournament, t.team)} aria-current={here === t.team ? "page" : undefined} title={t.team} aria-label={t.team}>
              <Flag team={t.team} />
              <span className="name"><strong>{t.team}</strong><small>{t.character}</small></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Browser() {
  const wide = useMedia("(min-width: 1200px)");  // narrow screens hide the panel, so it loads nothing there
  if (!wide) return null;
  return <aside className="browser" aria-label="Team browser"><Suspense fallback={<div className="browser-panel" />}><Panel /></Suspense></aside>;
}
