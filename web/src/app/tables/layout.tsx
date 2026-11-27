import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tables",
  description: "Open and download every public team-level table.",
};

export default function TablesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
