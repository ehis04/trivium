import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Matches",
  description: "Every match, with whether the result was earned by the play.",
};

export default function MatchesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
