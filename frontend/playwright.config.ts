import { defineConfig } from '@playwright/test';
import { testSite } from './tests/support/urls';
export default defineConfig({
  testDir: './tests/browser', timeout: 90000, expect: { timeout: 10000 }, workers: 1, retries: 0,
  reporter: [['list'], ['json', { outputFile: process.env.KIRINET_BASE_PATH ? '../qa/pages-regression-results.json' : '../qa/browser-results.json' }]],
  webServer: { command: 'node ../tools/serve.cjs', url: testSite, reuseExistingServer: !process.env.CI, timeout: 10000 },
  use: { baseURL: testSite, locale: 'ru-RU', viewport: { width: 1440, height: 960 },
    channel: process.platform === 'win32' ? 'chrome' : undefined, screenshot: 'only-on-failure', trace: 'retain-on-failure',
    launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
});
