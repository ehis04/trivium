"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FALLBACK_ROLES } from "@/lib/roles";
import { useRole } from "@/lib/role-context";
import type { RoleKey } from "@/lib/types";

export default function Home() {
  const { setRole } = useRole();
  const router = useRouter();
  const choose = (role: RoleKey, landing: string) => {
    setRole(role);
    router.push(`${landing}/`);
  };
  return (
    <div className="page">
      <div className="stack">
        <p className="eyebrow">Tactical profiles</p>
        <h1>How teams play, and what to do about it</h1>
        <p className="lede">
          Every national team gets a profile of how it controls games, builds and creates, and defends at a cost. Pick how
          you want to read it. You can change this any time at the top of the page.
        </p>
      </div>
      <div className="grid two">
        {FALLBACK_ROLES.map((r) => (
          <button key={r.role} className="card" style={{ textAlign: "left", cursor: "pointer", font: "inherit" }}
                  onClick={() => choose(r.role, r.landing)}>
            <h2>{r.label}</h2>
            <span className="small">For {r.audience}.</span>
            <span className="chip">{r.headline}</span>
          </button>
        ))}
      </div>
      <p className="footer">
        Profiles describe how a team plays, not who will win. All figures are for teams and tournaments; no player is shown.{" "}
        <Link href="/privacy/">Privacy</Link>
      </p>
    </div>
  );
}
