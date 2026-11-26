import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pitch view",
  description: "See a national team's shape and territory on the pitch, match by match.",
};

export default function PitchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
