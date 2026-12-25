/**
 * 產生社群分享圖與手機主畫面圖示。
 *
 * 用法：npm run images
 * 網站名稱、標語或顏色改變後執行一次，並把 public/ 內更新的圖片一起存檔。
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { site } from '../src/config/site.ts';

const root = path.resolve(import.meta.dirname, '..');
const [tokens, logo] = await Promise.all([
  readFile(path.join(root, 'src/styles/tokens.css'), 'utf8'),
  readFile(path.join(root, 'public/favicon.svg'), 'utf8'),
]);

const images = [
  {
    file: 'og-image.png',
    width: 1200,
    height: 630,
    body: `
      <main>
        ${logo}
        <h1>${site.name}</h1>
        <p>${site.tagline}</p>
        <small>由${site.author}整理的兒童常見疾病衛教</small>
      </main>`,
    css: `
      body { border-left: 40px solid var(--teal); }
      main { height: 630px; padding: 0 96px; display: flex; flex-direction: column; justify-content: center; }
      svg { width: 112px; margin: 0 0 28px -14px; }
      h1 { margin: 0; font-size: 92px; line-height: 1.25; color: var(--heading); }
      p { margin: 16px 0 0; font-size: 46px; font-weight: 700; color: var(--teal-strong); }
      small { margin-top: 44px; padding-top: 28px; border-top: 3px solid var(--teal-line); font-size: 32px; color: var(--ink-soft); }`,
  },
  {
    file: 'apple-touch-icon.png',
    width: 180,
    height: 180,
    body: logo,
    css: 'body { display: grid; place-items: center; height: 180px; background: var(--teal-soft); } svg { width: 136px; }',
  },
];

const browser = await chromium.launch();
for (const { file, width, height, body, css } of images) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><html lang="${site.language}"><meta charset="utf-8">
    <style>${tokens} * { box-sizing: border-box; } body { margin: 0; background: var(--paper); font-family: var(--font-sans); } ${css}</style>
    <body>${body}</body></html>`);
  await page.screenshot({ path: path.join(root, 'public', file) });
  await page.close();
  console.log(`已產生 public/${file}（${width}×${height}）`);
}
await browser.close();
