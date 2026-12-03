import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '/opt/visual',
  testMatch: 'form.spec.mjs',
  snapshotPathTemplate: '/opt/visual/baselines/{projectName}/{arg}{ext}',
  outputDir: '/tmp/visual-results',
  workers: 1,
  retries: 0,
  timeout: 30000,
  reporter: [['list']],
  expect: { timeout: 10000, toHaveScreenshot: { animations: 'disabled', caret: 'hide', threshold: 0.1, maxDiffPixels: 0 } },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    colorScheme: 'light',
    deviceScaleFactor: 1,
    launchOptions: { args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--renderer-process-limit=1'] }
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1100 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } }
  ],
  webServer: { cwd: process.cwd(), command: 'node /opt/visual/serve.mjs', url: 'http://127.0.0.1:4173/formularz/', timeout: 10000, reuseExistingServer: false }
});
