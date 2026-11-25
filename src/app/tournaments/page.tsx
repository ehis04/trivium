"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { LEVEL_LABEL, tournamentsOf } from "@/lib/selection";
import type { Level } from "@/lib/types";
import { LoadState } from "@/components/ui";

export default function Tournaments() {
  const t = useLoad("tournaments", () => api.tournaments());
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Tournaments</p>
        <h1>Pick a tournament</h1>
        <p className="lede">Every team in each event has a profile. Senior and U-17 events are kept apart.</p>
      </div>
      <LoadState loading={t.loading} error={t.error}>
        {(["senior", "u17"] as Level[]).map((level) => {
          const rows = tournamentsOf(t.data, level);
          if (!rows.length) return null;
          return (
            <section key={level} className="stack" aria-label={`${LEVEL_LABEL[level]} tournaments`}>
              <h2>{LEVEL_LABEL[level]}</h2>
              <div className="grid two">
                {rows.map((r) => (
                  <Link key={r.tournament} className="card" href={`/teams/?level=${r.level}&tournament=${encodeURIComponent(r.tournament)}`}>
                    <span className={`chip ${r.level === "u17" ? "purple" : ""}`} style={{ alignSelf: "flex-start" }}>{r.level === "u17" ? "U-17" : "Senior"}</span>
                    <strong style={{ fontSize: "1.1rem" }}>{r.label}</strong>
                    <span className="small">{r.teams} teams · {r.matches} matches{r.first_match ? ` · ${r.first_match.slice(0, 4)}` : ""}</span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </LoadState>
    </div>
  );
}
