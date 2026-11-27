"use client";

import { useState } from "react";
import { downloadForOffline, type Progress } from "@/lib/offline";
import { useRole } from "@/lib/role-context";

export function OfflineDownload() {
  const { role, view } = useRole();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const start = async () => {
    setState("running");
    try {
      await downloadForOffline(role, setProgress);
      setState("done");
    } catch {
      setState("error");
    }
  };
  return (
    <div className="stack">
      <h2>Use offline</h2>
      <p className="small">Save every team page, written for the {view.label} view, on this device. It takes a minute and is a few megabytes.</p>
      <div className="row">
        <button className="btn secondary" onClick={start} disabled={state === "running"}>
          {state === "done" ? "Saved. Save again" : "Save for offline"}
        </button>
        {progress && state === "running" && <span role="status" className="small">{progress.done} of {progress.total} teams</span>}
        {state === "done" && <span role="status" className="small">Saved on this device.</span>}
        {state === "error" && <span role="alert" className="small">Could not save everything. Check the connection and try again.</span>}
      </div>
    </div>
  );
}
