import { defineConfig, devices } from "@playwright/test";

const port = 3199;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  use: {
    baseURL,
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    launchOptions: { executablePath: process.env.SOLWRAP_CHROME },
  },
  webServer: {
    url: baseURL,
    command: `pnpm start --hostname 127.0.0.1 --port ${port}`,
    reuseExistingServer: !process.env.CI,
    env: { NEXT_PUBLIC_APP_URL: baseURL },
  },
});
