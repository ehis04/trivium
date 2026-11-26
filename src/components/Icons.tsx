import type { ReactNode } from "react";

export type IconName =
  | "home" | "teams" | "matches" | "matchup" | "pitch" | "graphs" | "ask" | "trophy" | "methods" | "tables" | "search"
  | "fold" | "left" | "right" | "down" | "menu" | "close" | "arrow" | "swap" | "shield" | "bolt" | "target" | "download" | "info";

const PATHS: Record<IconName, ReactNode> = {
  home: <><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></>,
  teams: <><circle cx="9" cy="8" r="3.2" /><path d="M2.8 19c.4-3.4 3-5.2 6.2-5.2s5.8 1.8 6.2 5.2" /><circle cx="17.5" cy="9" r="2.4" /><path d="M16.5 14.2c2.8-.3 4.4 1.3 4.7 4.2" /></>,
  matches: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.6" /></>,
  matchup: <><path d="M4 7h11l-3-3" /><path d="M20 17H9l3 3" /><circle cx="6" cy="17" r="2" /><circle cx="18" cy="7" r="2" /></>,
  pitch: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.4" /><path d="M3 9.5h2.8v5H3M21 9.5h-2.8v5H21" /></>,
  graphs: <><path d="M4 19V5" /><path d="M4 19h16" /><path d="m7.5 15 3.5-4.5 3 2.5 4.5-6" /></>,
  ask: <><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" /><path d="M9.2 9.4c.4-1.2 1.4-1.8 2.6-1.8 1.5 0 2.5.9 2.5 2.1 0 1.8-2.3 1.8-2.3 3.3" /><path d="M12 14.9h.01" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3" /><path d="M12 13v4M8.5 20h7M10 17h4" /></>,
  methods: <><path d="M9 3h6M10 3v6.5L5.2 18a2 2 0 0 0 1.7 3h10.2a2 2 0 0 0 1.7-3L14 9.5V3" /><path d="M7.6 15h8.8" /></>,
  tables: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M3 10h18M9 10v9.5M15 10v9.5" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  left: <path d="m14.5 6-6 6 6 6" />,
  right: <path d="m9.5 6 6 6-6 6" />,
  down: <path d="m6 9.5 6 6 6-6" />,
  fold: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M9 4v16M16 9l-3 3 3 3" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  swap: <><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></>,
  shield: <><path d="M12 3 5 6v5.5c0 4.2 2.8 7.4 7 9 4.2-1.6 7-4.8 7-9V6l-7-3Z" /></>,
  bolt: <><path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" /></>,
  download: <><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
};

export function Icon({ name, size = 22, label }: { name: IconName; size?: number; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
         strokeLinejoin="round" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {PATHS[name]}
    </svg>
  );
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="#fff">
        <rect x="3" y="12" width="5" height="9" /><rect x="9.5" y="3" width="5" height="18" /><rect x="16" y="8" width="5" height="13" opacity="0.75" />
      </svg>
    </span>
  );
}
