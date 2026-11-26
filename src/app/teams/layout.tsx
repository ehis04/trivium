import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Teams",
  description: "Browse every national team and tournament, and open a team's tactical profile.",
};

export default function TeamsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
