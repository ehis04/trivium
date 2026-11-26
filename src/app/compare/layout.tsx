import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compare teams",
  description: "Two to four national teams side by side on the same measures.",
};

export default function CompareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
