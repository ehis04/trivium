import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tournaments",
  description: "Each tournament's teams, styles and matches.",
};

export default function TournamentsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
