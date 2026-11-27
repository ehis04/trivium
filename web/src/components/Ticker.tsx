"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/hooks";
import { matchLink, tournamentsOf } from "@/lib/selection";
import { Flag } from "./Flag";
import { Icon } from "./Icons";

const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A strip of one tournament's results, final first. */
export function Ticker() {
  const [chosen, setChosen] = useState("");
  const tours = useLoad("tournaments", () => api.tournaments());
  const list = [...tournamentsOf(tours.data, "senior"), ...tournamentsOf(tours.data, "u17")];
  const current = list.find((t) => t.tournament === chosen) ?? list.find((t) => t.tournament === "senior_men_wc2022") ?? list[0];
  const matches = useLoad(current ? `ticker/${current.tournament}` : null, () => api.matches(current!.level, current!.tournament));
  const track = useRef<HTMLDivElement>(null);
  const move = (by: number) => track.current?.scrollBy({ left: by, behavior: "smooth" });
  return (
    <div className="ticker" role="region" aria-label="Results">
      <select aria-label="Results from" value={current?.tournament ?? ""} onChange={(e) => setChosen(e.target.value)}>
        {list.map((t) => <option key={t.tournament} value={t.tournament}>{t.label}</option>)}
      </select>
      <button className="round" aria-label="Earlier results" onClick={() => move(-480)}><Icon name="left" size={18} /></button>
      <div className="ticker-track" ref={track} tabIndex={0} aria-label="Match results">
        {[...(matches.data ?? [])].reverse().map((m) => (
          <Link key={m.match_id} className="tick-card" href={matchLink(m.level, m.tournament, m.match_id)} aria-label={`${m.home_team} ${m.home_score}, ${m.away_team} ${m.away_score}, ${day(m.match_date)}`}>
            <time dateTime={m.match_date}>{day(m.match_date)}</time>
            <Flag team={m.home_team} /><span>{m.home_score} – {m.away_score}</span><Flag team={m.away_team} />
          </Link>
        ))}
      </div>
      <button className="round" aria-label="More results" onClick={() => move(480)}><Icon name="right" size={18} /></button>
    </div>
  );
}
