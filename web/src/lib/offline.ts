import { api } from "./api";
import type { RoleKey } from "./types";

export interface Progress {
  done: number;
  total: number;
}

/** Fetch the lists and every team page for one role, so the service worker keeps them for use with no connection. */
export async function downloadForOffline(role: RoleKey, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<void> {
  await Promise.all([api.roles(), api.tournaments(), api.overview(), api.methods(), api.tables()]);
  const tournaments = await api.tournaments();
  const lists = await Promise.all(tournaments.map((t) => api.teams(t.level, t.tournament)));
  await Promise.all(tournaments.map((t) => api.matches(t.level, t.tournament)));
  const jobs = lists.flat();
  let done = 0;
  onProgress({ done, total: jobs.length });
  const queue = [...jobs];
  const worker = async () => {
    while (queue.length && !signal?.aborted) {
      const t = queue.shift()!;
      await api.team(t.level, t.tournament, t.team, role).catch(() => undefined);
      done += 1;
      onProgress({ done, total: jobs.length });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}
