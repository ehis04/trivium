import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Match report",
  description: "One match read from the play: control, chances over time and whether the result was earned.",
};

export default function MatchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
