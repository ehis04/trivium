/* eslint-disable @next/next/no-img-element */
import { flagSrc, initials } from "@/lib/flags";

type Size = "sm" | "lg" | "xl";

/** A team's flag, or a plain initials badge when there is no flag for the name. */
export function Flag({ team, size = "sm" }: { team: string; size?: Size }) {
  const src = flagSrc(team);
  const cls = size === "sm" ? "" : size;
  if (!src) return <span className={`badge ${cls}`} aria-hidden="true">{initials(team)}</span>;
  return <img className={`flag ${cls}`} src={src} alt="" width={size === "xl" ? 84 : size === "lg" ? 56 : 28} height={size === "xl" ? 63 : size === "lg" ? 42 : 21} loading="lazy" />;
}

export function TeamLine({ team, size = "sm" }: { team: string; size?: Size }) {
  return <span className="teamline"><Flag team={team} size={size} /><span>{team}</span></span>;
}
