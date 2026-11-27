import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Graphs",
  description: "Scatter maps, rankings and heat tables comparing the teams of a tournament.",
};

export default function GraphsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
