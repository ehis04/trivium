"use client";

import { Suspense } from "react";
import { MatchupExplorer } from "@/components/MatchupExplorer";

export default function Page() {
  return <Suspense fallback={<div className="page"><p role="status" className="small">Loading…</p></div>}><MatchupExplorer mode="matchup" /></Suspense>;
}
