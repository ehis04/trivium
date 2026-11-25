"use client";

import { api } from "./api";
import { useLoad } from "./hooks";
import type { PosRow, TeamData, ZoneRow } from "./matchup";
import type { Level, RoleKey } from "./types";

/** A team's page plus, for U-17 teams, its zone map and average positions. Null while loading or when the team is not chosen. */
export function useTeamData(level: Level, tournament: string, team: string, role: RoleKey = "coach") {
  const key = tournament && team ? `td/${level}/${tournament}/${team}/${role}` : null;
  return useLoad<TeamData>(key, async (signal) => {
    void signal;
    const page = await api.team(level, tournament, team, role);
    let zones: ZoneRow[] | null = null;
    let positions: PosRow[] | null = null;
    if (level === "u17") {
      const [z, p] = await Promise.all([
        api.table("team_tournament_zone", { level, tournament, team, limit: 50 }),
        api.table("average_position_group", { level, tournament, team, limit: 50 }),
      ]);
      zones = z.rows as unknown as ZoneRow[];
      positions = p.rows as unknown as PosRow[];
    }
    return { level, tournament, team, page, zones, positions };
  });
}
