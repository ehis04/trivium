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
    // wait until the page has loaded and settled, so saving files for offline use never slows the first view
    const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    let timer: number | undefined;
    const later = () => { timer = window.setTimeout(register, 2500); };
    if (document.readyState === "complete") later();
    else window.addEventListener("load", later, { once: true });
    return () => { window.removeEventListener("load", later); window.clearTimeout(timer); };
  }, []);
  return null;
}
