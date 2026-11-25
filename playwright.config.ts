import { defineConfig, devices } from "@playwright/test";

const WEB = "http://localhost:4020";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: WEB, trace: "retain-on-failure" },
  webServer: [
    { command: "node e2e/mock-api.mjs", url: "http://localhost:4010/health", reuseExistingServer: true },
    { command: "node e2e/static-server.mjs", url: WEB, reuseExistingServer: true },
  ],
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
});
