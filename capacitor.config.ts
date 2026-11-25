import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.trivium.profiles",
  appName: "Trivium",
  webDir: "out",
  backgroundColor: "#f6f5f1",
  server: { androidScheme: "https", iosScheme: "capacitor" },
  ios: { contentInset: "automatic", limitsNavigationsToAppBoundDomains: false },
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#0f5c5c", showSpinner: false, launchAutoHide: true },
    StatusBar: { style: "DARK", backgroundColor: "#0f5c5c" },
  },
};

export default config;
