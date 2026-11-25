"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The old overview now lives in Graphs. */
export default function Overview() {
  const router = useRouter();
  useEffect(() => { router.replace("/graphs/"); }, [router]);
  return <div className="page"><p role="status" className="small">Opening the graphs…</p></div>;
}
