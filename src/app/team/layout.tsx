import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Team profile",
  description: "How a national team controls games, builds and creates, and defends, with advice on playing against it.",
};

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  return children;
}
