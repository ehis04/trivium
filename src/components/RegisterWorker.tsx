"use client";

import { useEffect } from "react";
import { isNative, restoreFromPreferences, startNative } from "@/lib/native";
import { ROLE_STORAGE_KEY } from "@/lib/roles";
import { notifyStored } from "@/lib/store";

/** Starts the app: the service worker in a browser; the splash screen and saved choices in the phone app. */
export function RegisterWorker() {
  useEffect(() => {
    if (isNative()) {
      void restoreFromPreferences([ROLE_STORAGE_KEY, "trivium.followed"]).then((changed) => changed && notifyStored());
      void startNative();
      return;
    }
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
  }, []);
  return null;
}
