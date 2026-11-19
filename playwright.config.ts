import { defineConfig, devices } from '@playwright/test';

const PORT = 4310;

/**
 * E2E chạy trên bản build production (pnpm build) với DB trong bộ nhớ.
 * Không test nào gọi mạng thật tới TikTok: chỉ dùng SimulatorProvider.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node apps/server/dist/index.js',
    url: `http://127.0.0.1:${PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PORT), HOST: '127.0.0.1', DB_PATH: ':memory:', LOG_LEVEL: 'warn' },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--ignore-gpu-blocklist', '--enable-gpu'] },
      },
    },
  ],
});
