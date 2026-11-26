import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.trivium.profiles",
  appName: "Trivium",
  webDir: "out",
  backgroundColor: "#090b0a",
  server: { androidScheme: "https", iosScheme: "capacitor" },
  ios: { contentInset: "automatic", limitsNavigationsToAppBoundDomains: false },
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#0b0b0b", showSpinner: false, launchAutoHide: true },
    StatusBar: { style: "DARK", backgroundColor: "#0b0b0b" },
  },
};

export default config;
