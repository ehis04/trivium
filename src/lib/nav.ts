import type { IconName } from "@/components/Icons";

export interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: IconName;
  group: "Explore" | "Tools" | "Learn";
}

export const NAV: NavItem[] = [
  { key: "home", label: "Home", href: "/", icon: "home", group: "Explore" },
  { key: "teams", label: "Teams", href: "/teams/", icon: "teams", group: "Explore" },
  { key: "matches", label: "Matches", href: "/matches/", icon: "matches", group: "Explore" },
  { key: "tournaments", label: "Tournaments", href: "/tournaments/", icon: "trophy", group: "Explore" },
  { key: "matchup", label: "Matchup lab", href: "/matchup/", icon: "matchup", group: "Tools" },
  { key: "pitch", label: "Pitch view", href: "/pitch/", icon: "pitch", group: "Tools" },
  { key: "graphs", label: "Graphs", href: "/graphs/", icon: "graphs", group: "Tools" },
  { key: "ask", label: "Ask", href: "/ask/", icon: "ask", group: "Tools" },
  { key: "how", label: "How it was built", href: "/how/", icon: "methods", group: "Learn" },
  { key: "methods", label: "Methods", href: "/methods/", icon: "methods", group: "Learn" },
  { key: "tables", label: "Tables", href: "/tables/", icon: "tables", group: "Learn" },
];

export const MOBILE_NAV = ["home", "teams", "matchup", "graphs", "ask"];

/** The tools each role is pointed at first (shown as "for you" on the home page and in the side rail). */
export const ROLE_PICKS: Record<string, string[]> = {
  coach: ["matchup", "pitch", "teams"],
  analyst: ["methods", "graphs", "tables"],
  fan: ["matches", "tournaments", "ask"],
  federation: ["graphs", "teams", "methods"],
};

export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href) || (href === "/teams/" && pathname.startsWith("/team/")) || (href === "/matches/" && pathname.startsWith("/match/"));
}
