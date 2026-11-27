import { Capacitor } from "@capacitor/core";

export const isNative = (): boolean => typeof window !== "undefined" && Capacitor.isNativePlatform();

/** Open the system share sheet in the app, the browser's share sheet on phones, or copy the link. */
export async function shareLink(title: string, url: string): Promise<"shared" | "copied" | "failed"> {
  try {
    if (isNative()) {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title, url, dialogTitle: "Share this team" });
      return "shared";
    }
    if (navigator.share) {
      await navigator.share({ title, url });
      return "shared";
    }
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Saved choices (role, followed teams) are also kept in the app's own storage, which the system does not clear. */
export async function mirrorToPreferences(key: string, value: string): Promise<void> {
  if (!isNative()) return;
  const { Preferences } = await import("@capacitor/preferences");
  await Preferences.set({ key, value });
}

export async function restoreFromPreferences(keys: string[]): Promise<boolean> {
  if (!isNative()) return false;
  const { Preferences } = await import("@capacitor/preferences");
  let changed = false;
  for (const key of keys) {
    if (window.localStorage.getItem(key) !== null) continue;
    const { value } = await Preferences.get({ key });
    if (value !== null) {
      window.localStorage.setItem(key, value);
      changed = true;
    }
  }
  return changed;
}

export async function startNative(): Promise<void> {
  if (!isNative()) return;
  const [{ SplashScreen }, { StatusBar, Style }] = await Promise.all([import("@capacitor/splash-screen"), import("@capacitor/status-bar")]);
  await StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
  await SplashScreen.hide().catch(() => undefined);
}
