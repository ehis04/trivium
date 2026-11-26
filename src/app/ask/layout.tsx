import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ask",
  description: "Ask a question in plain English and get an answer from the team-level tables.",
};

export default function AskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
