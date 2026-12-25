import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { resolveDeployment } from '../../src/config/deployment.ts';

const { site, base } = resolveDeployment();
const articleUrl = `${site}${base === '/' ? '' : base}/articles/sample-approved/`;

function decode(image: Buffer): string | undefined {
  const { data, width, height } = PNG.sync.read(image);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

async function openDialog(page: Page) {
  await page.goto('articles/sample-approved/');
  await page.getByRole('button', { name: '分享這篇衛教' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

test('畫面上的 QR code 可以掃描，並直接指向這篇文章', async ({ page }) => {
  const dialog = await openDialog(page);
  const image = dialog.getByRole('img', { name: '「測試發燒」文章的 QR code' });
  await expect(image).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => decode(await image.screenshot())).toBe(articleUrl);
});

test('列印時才出現 QR code、網址與版本，紙本也能找到最新內容', async ({ page }) => {
  await page.goto('articles/sample-approved/');
  const note = page.locator('.print-note');
  await expect(note).toBeHidden();

  await page.emulateMedia({ media: 'print' });
  await expect(note).toContainText(articleUrl);
  await expect(note).toContainText('版本 1.0.0，最後更新 2026 年 1 月 2 日');
  const image = note.getByRole('img', { name: '這篇文章的 QR code' });
  expect(decode(await image.screenshot())).toBe(articleUrl);
  await expect(page.getByRole('button', { name: '分享這篇衛教' })).toBeHidden();
});

test('可以下載 QR code 圖片', async ({ page }) => {
  const dialog = await openDialog(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('link', { name: '下載 QR 圖片' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('兒急筆記-測試發燒-QRcode.png');
  expect(decode(await readFile(await download.path()))).toBe(articleUrl);
});

test('可以複製文章連結', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit 不允許測試程式讀取剪貼簿');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const dialog = await openDialog(page);
  await dialog.getByRole('button', { name: '複製文章連結' }).click();
  await expect(dialog.getByRole('status')).toHaveText('已複製文章連結');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(articleUrl);
});

test('瀏覽器不允許自動複製時，選取網址讓使用者自己複製', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('denied')) },
    });
  });
  const dialog = await openDialog(page);
  await dialog.getByRole('button', { name: '複製文章連結' }).click();
  await expect(dialog.getByRole('status')).toContainText('請複製上方已選取的網址');
  expect(await page.evaluate(() => getSelection()?.toString() || (document.activeElement as HTMLInputElement).value)).toBe(articleUrl);
});

test('支援手機分享時顯示按鈕，並傳出文章標題與網址', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: (data: ShareData) => {
        document.documentElement.dataset.shared = JSON.stringify(data);
        return Promise.resolve();
      },
    });
  });
  const dialog = await openDialog(page);
  await dialog.getByRole('button', { name: '用手機分享' }).click();
  expect(await page.evaluate(() => JSON.parse(document.documentElement.dataset.shared!))).toEqual({
    title: '測試發燒｜Erich醫師的兒急筆記',
    url: articleUrl,
  });
});

test('不支援手機分享時不顯示按鈕', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  const dialog = await openDialog(page);
  await expect(dialog.getByRole('button', { name: '用手機分享' })).toBeHidden();
});

test('視窗完整顯示在畫面內，並可用按鈕、Esc 或點擊背景關閉', async ({ page, browserName }) => {
  const dialog = await openDialog(page);
  const box = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

  await dialog.getByRole('button', { name: '關閉' }).click();
  await expect(dialog).toBeHidden();
  // Safari 點擊按鈕時不會取得焦點，因此關閉後也沒有可以返回的位置
  if (browserName !== 'webkit') {
    await expect(page.getByRole('button', { name: '分享這篇衛教' })).toBeFocused();
  }

  await page.getByRole('button', { name: 'QR code' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'QR code' }).click();
  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
});
