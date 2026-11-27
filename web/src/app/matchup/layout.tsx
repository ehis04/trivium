import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Matchup lab",
  description: "Set two national teams on one pitch and read how their styles meet. It describes play, not results.",
};

export default function MatchupLayout({ children }: { children: React.ReactNode }) {
  return children;
}
