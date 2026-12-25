import { defineConfig, devices } from '@playwright/test';
import { resolveDeployment } from './src/config/deployment.ts';

const port = 4173;
const { base } = resolveDeployment();
const baseURL = `http://localhost:${port}${base === '/' ? '/' : `${base}/`}`;

/**
 * 瀏覽器測試使用 tests/fixtures 的假文章，發布規則與正式網站完全相同。
 * iphone 使用 WebKit（Safari 的核心），需要先執行 npx playwright install webkit。
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: '100%',
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    trace: 'off',
    // Linux 沒有設定 UTF-8 語系時，瀏覽器會把中文檔名改成 download
    launchOptions: { env: { ...process.env, LC_ALL: 'C.UTF-8' } },
  },
  projects: [
    {
      name: 'mobile-320',
      use: { ...devices['Pixel 7'], viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 },
    },
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- ${port}`,
    env: { CONTENT_MODE: 'fixtures' },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
