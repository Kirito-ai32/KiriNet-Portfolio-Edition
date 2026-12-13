import { defineConfig } from '@playwright/test';
import { testSite } from './tests/support/urls';
const live = !new URL(testSite).hostname.match(/^(127\.0\.0\.1|localhost)$/);
export default defineConfig({
  testDir: './tests/pages', outputDir: './test-results-pages', timeout: 120000, expect: { timeout: 30000 }, workers: 1, retries: 0,
  reporter: [['list'], ['json', { outputFile: live ? '../qa/pages-live-results.json' : '../qa/pages-local-results.json' }]],
  webServer: live ? undefined : { command: 'node ../tools/serve.cjs', url: testSite, reuseExistingServer: !process.env.CI, timeout: 10000 },
  use: { baseURL: testSite, locale: 'ru-RU', viewport: { width: 1440, height: 960 }, channel: process.platform === 'win32' ? 'chrome' : undefined,
    screenshot: 'only-on-failure', trace: 'retain-on-failure' },
});
