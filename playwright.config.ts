import { defineConfig, devices } from '@playwright/test';

const name = process.env.PW_NAME ?? 'foundation';
const port = Number(process.env.PW_PORT ?? 4310);
const launchOptions = {
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
};

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: `.out/results-${name}`,
  workers: name === 'all' ? 2 : undefined,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${port}`, trace: 'off' },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions },
    },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        launchOptions,
      },
    },
  ],
  webServer: {
    command: 'node scripts/pw-server.mjs',
    port,
    reuseExistingServer: false,
    timeout: 120000,
    env: { PW_NAME: name, PW_PORT: String(port) },
  },
});
