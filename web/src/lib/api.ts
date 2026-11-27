import { cacheGet, cachePut } from "./datacache";
import type {
  AskAnswer, AskStatus, ComparePage, Level, MatchPage, Methods, Overview, RoleKey, RoleView, TableInfo, TeamPage,
  TeamRow, TournamentRow,
} from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const FRESH_MS = 10 * 60 * 1000;
const memory = new Map<string, { at: number; answer: Promise<unknown> }>();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One request to the service. A busy answer (429) is retried; with no connection the last saved answer is used. */
async function request<T>(path: string): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${API_URL}${path}`, { headers: { Accept: "application/json" } });
    } catch {
      const saved = await cacheGet<T>(path);
      if (saved !== undefined) return saved;
      throw new ApiError(0, "No connection, and this page was not saved on this device.");
    }
    if (response.status === 429 && attempt < 3) { await wait(1500 * 2 ** attempt); continue; }
    if (!response.ok) {
      const saved = response.status >= 429 ? await cacheGet<T>(path) : undefined;
      if (saved !== undefined) return saved;
      throw new ApiError(response.status, response.status === 429 ? "The data service is busy. Try again in a minute." : `The data service answered ${response.status}.`);
    }
    const data = (await response.json()) as T;
    void cachePut(path, data);
    return data;
  }
}

/** The data changes only when it is rebuilt, so each answer is asked for once and shared by every part of the page. */
function get<T>(path: string): Promise<T> {
  const held = memory.get(path);
  if (held && Date.now() - held.at < FRESH_MS) return held.answer as Promise<T>;
  const answer = request<T>(path);
  memory.set(path, { at: Date.now(), answer });
  answer.catch(() => memory.delete(path));
  return answer;
}

const q = (params: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") s.set(k, String(v));
  const text = s.toString();
  return text ? `?${text}` : "";
};

export const api = {
  roles: () => get<RoleView[]>("/roles"),
  role: (role: RoleKey) => get<RoleView>(`/roles/${role}`),
  tournaments: () => get<TournamentRow[]>("/tournaments"),
  overview: () => get<Overview>("/overview"),
  teams: (level?: Level, tournament?: string) => get<TeamRow[]>(`/teams${q({ level, tournament })}`),
  team: (level: Level, tournament: string, team: string, role: RoleKey) =>
    get<TeamPage>(`/teams/${level}/${encodeURIComponent(tournament)}/${encodeURIComponent(team)}${q({ role })}`),
  matches: (level?: Level, tournament?: string, team?: string) =>
    get<Array<{ level: Level; tournament: string; match_id: number; match_date: string; competition_stage: string;
      home_team: string; away_team: string; home_score: number; away_score: number; shootout: boolean; shootout_winner: string | null }>>(
      `/matches${q({ level, tournament, team })}`),
  match: (level: Level, tournament: string, id: number) =>
    get<MatchPage>(`/matches/${level}/${encodeURIComponent(tournament)}/${id}`),
  compare: (level: Level, tournament: string, a: string, b: string, role: RoleKey) =>
    get<ComparePage>(`/compare${q({ level, tournament, team_a: a, team_b: b, role })}`),
  methods: () => get<Methods>("/methods"),
  tables: () => get<TableInfo[]>("/tables"),
  askStatus: () => request<AskStatus>("/ask/status"),
  ask: async (question: string): Promise<AskAnswer> => {
    const response = await fetch(`${API_URL}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    if (response.status === 429) throw new ApiError(429, "Too many questions just now. Try again in a minute.");
    if (!response.ok) throw new ApiError(response.status, "The question could not be answered.");
    return (await response.json()) as AskAnswer;
  },
  table: (name: string, params: { level?: Level; tournament?: string; team?: string; limit?: number }) =>
    get<{ name: string; total: number; rows: Array<Record<string, number | string | boolean | null>> }>(`/tables/${encodeURIComponent(name)}${q(params)}`),
  tableUrl: (name: string, format: "csv" | "json" = "csv") => `${API_URL}/tables/${encodeURIComponent(name)}${q({ format })}`,
};
