import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './scripts/e2e',
  outputDir: './data/e2e-results',
  timeout: 90000,
  expect: { timeout: 12000 },
  workers: 1,
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:3000',
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
});
