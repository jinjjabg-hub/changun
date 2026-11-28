import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
/** 이미 떠 있는 서버(예: STATIC_EXPORT=1 로 만든 out/ 을 띄운 것)에 돌리려면 주소를 준다. */
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: external ?? `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // 기본은 프로덕션 빌드로 확인한다. E2E_DEV=1 이면 개발 서버(하이드레이션 경고까지 확인할 때).
  webServer: external
    ? undefined
    : {
        command: process.env.E2E_DEV ? `npm run dev -- --port ${port}` : `npm run build && npm run start -- --port ${port}`,
        url: `http://localhost:${port}`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
