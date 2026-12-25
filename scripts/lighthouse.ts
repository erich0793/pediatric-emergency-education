/**
 * 用 Lighthouse 量測網站品質（手機版，模擬中低階手機與慢速 4G）。
 *
 * 用法：npm run lighthouse
 *       npm run lighthouse -- production:about/ fixtures:articles/sample-approved/
 *
 * 目標寫成「內容模式:頁面路徑」。會先重新建置，再逐頁量測；一次只測一頁，分數才不會互相影響。
 * 完整報告存放在 lighthouse-reports/。
 */
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';
import { contentModes, resolveContentMode, type ContentMode } from '../src/config/content-mode.ts';
import { resolveDeployment } from '../src/config/deployment.ts';
import { root } from './lib/git.ts';
import { report } from './lib/report.ts';
import { serve } from './serve.ts';

const thresholds = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };
const defaultTargets = [
  'production:',
  'production:articles/',
  'production:about/',
  'fixtures:articles/sample-approved/',
];

const targets = (process.argv.length > 2 ? process.argv.slice(2) : defaultTargets).map((target) => {
  const [mode, page = ''] = target.split(':');
  return { mode: resolveContentMode({ CONTENT_MODE: mode }), page };
});
const modes = [...new Set(targets.map(({ mode }) => mode))];

await Promise.all(
  modes.map((mode) =>
    promisify(execFile)(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build', '--force'], {
      cwd: root,
      env: { ...process.env, CONTENT_MODE: mode },
    }),
  ),
);

const { base } = resolveDeployment();
const servers = new Map<ContentMode, Awaited<ReturnType<typeof serve>>>();
for (const mode of modes) {
  servers.set(mode, await serve(path.join(root, contentModes[mode].outDir), base));
}
const port = await freePort();
const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
const reports = path.join(root, 'lighthouse-reports');
await mkdir(reports, { recursive: true });

const problems: string[] = [];
for (const { mode, page } of targets) {
  const name = `${mode}:${page || '首頁'}`;
  const result = await lighthouse(servers.get(mode)!.url + page, {
    port,
    locale: 'zh-TW',
    output: 'html',
    logLevel: 'error',
    // 測試版刻意設定為不被搜尋引擎收錄，這一項只在正式網站有意義
    skipAudits: mode === 'production' ? null : ['is-crawlable'],
  });
  if (!result || result.lhr.runtimeError) {
    problems.push(`${name} 無法量測：${result?.lhr.runtimeError?.message ?? '沒有結果'}`);
    continue;
  }

  const { categories, audits } = result.lhr;
  const scores = Object.keys(thresholds).map((id) => Math.round((categories[id]?.score ?? 0) * 100));
  const metric = (id: string) => audits[id]?.displayValue ?? '—';
  console.log(
    `${name}\n  效能 ${scores[0]}｜無障礙 ${scores[1]}｜最佳做法 ${scores[2]}｜SEO ${scores[3]}` +
      `\n  最大內容顯示 ${metric('largest-contentful-paint')}｜版面位移 ${metric('cumulative-layout-shift')}` +
      `｜阻塞時間 ${metric('total-blocking-time')}｜總傳輸量 ${metric('total-byte-weight')}`,
  );
  Object.values(thresholds).forEach((threshold, index) => {
    if (scores[index]! < threshold) {
      const title = categories[Object.keys(thresholds)[index]!]?.title;
      problems.push(`${name} 的${title}為 ${scores[index]} 分，目標是 ${threshold} 分以上`);
    }
  });
  const file = `${mode}-${page.replaceAll('/', '-').replace(/-$/, '') || 'home'}.html`;
  await writeFile(path.join(reports, file), String(result.report));
}

await browser.close();
for (const server of servers.values()) server.close();
report('Lighthouse', problems, `${targets.length} 個頁面都達到目標，報告在 lighthouse-reports/`);

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port: available } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return available;
}
