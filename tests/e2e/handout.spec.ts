import { expect, test, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { resolveDeployment } from '../../src/config/deployment.ts';

const { site, base } = resolveDeployment();
const articles = ['sample-approved', 'sample-second', 'sample-guide'];
const articleUrl = (slug: string) => `${site}${base === '/' ? '' : base}/articles/${slug}/`;
const PT = 96 / 72;

function decode(image: Buffer): string | undefined {
  const { data, width, height } = PNG.sync.read(image);
  return jsQR(new Uint8ClampedArray(data), width, height)?.data;
}

/** 產生 PDF，回傳每一頁的寬與高（單位是 pt） */
async function printedPages(page: Page): Promise<number[][]> {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  const count = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
  const sizes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
  expect(sizes).toHaveLength(count);
  return sizes.map(([, width, height]) => [Math.round(Number(width)), Math.round(Number(height))]);
}

/** 列印版面中，直接含有文字的元素最小的字級（單位是 pt） */
async function smallestPrintedFont(page: Page): Promise<number> {
  await page.emulateMedia({ media: 'print' });
  const pixels = await page.evaluate(() =>
    Math.min(
      ...[...document.querySelectorAll('main *')]
        .filter(
          (element) =>
            element.checkVisibility() &&
            [...element.childNodes].some((node) => node instanceof Text && node.data.trim() !== ''),
        )
        .map((element) => parseFloat(getComputedStyle(element).fontSize)),
    ),
  );
  await page.emulateMedia({ media: null });
  return pixels / PT;
}

/** 在下載時加長文章的警訊清單，模擬內容很多的文章 */
async function openLongHandout(page: Page, items: number) {
  await page.route('**/sample-second/handout/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const extra = Array.from({ length: items }, (_, index) => `<li>增加的測試項目 ${index + 1}</li>`);
    const changed = html.replace('第三級測試項目乙</li>', (match) => match + extra.join(''));
    expect(changed).not.toBe(html);
    await route.fulfill({ response, body: changed });
  });
  await page.goto('articles/sample-second/handout/');
}

for (const slug of articles) {
  test.describe(`一頁單張：${slug}`, () => {
    test('包含文章的每一項就醫警訊，順序相同，而且沒有引用編號', async ({ page }) => {
      const itemsIn = (selector: string) =>
        page.locator(`${selector} li`).evaluateAll((items) =>
          items.map((item) => {
            const copy = item.cloneNode(true) as Element;
            copy.querySelectorAll('.cite').forEach((cite) => cite.remove());
            return copy.textContent!.trim();
          }),
        );
      await page.goto(`articles/${slug}/`);
      const expected = await itemsIn('section:has(#when-to-seek-care)');
      expect(expected.length).toBeGreaterThan(0);

      await page.goto(`articles/${slug}/handout/`);
      expect(await itemsIn('[data-handout-danger]')).toEqual(expected);
      await expect(page.locator('[data-handout]')).not.toContainText(/\[\d+\]|\[@/);
      await expect(page.locator('[data-handout]')).toContainText('完整說明與參考資料，請掃描 QR code');
    });

    test('印成一張 A4，字級不小於 10pt，按鈕不會印出來', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', '只有 Chromium 可以在測試中產生 PDF');
      await page.goto(`articles/${slug}/handout/`);
      expect(await printedPages(page)).toEqual([[595, 842]]);
      expect(await smallestPrintedFont(page)).toBeGreaterThanOrEqual(9.99);

      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('.print-actions')).toBeHidden();
    });

    test('QR code 可以掃描，並指向完整文章', async ({ page }) => {
      await page.goto(`articles/${slug}/handout/`);
      const image = page.getByRole('img', { name: '這篇文章的 QR code' });
      expect(decode(await image.screenshot())).toBe(articleUrl(slug));
    });
  });
}

test('三種就醫等級各有文字標籤與不同的框線，附加條件的引導句保留原句', async ({ page }) => {
  await page.goto('articles/sample-second/handout/');
  await expect(page.locator('.care-box__label')).toHaveText([
    '請撥打 119',
    '請立即前往急診',
    '危險警訊',
    '請當天就醫；診所休診時，請前往急診',
  ]);
  await expect(page.locator('.care-box').nth(2)).toContainText(
    '符合測試條件的孩子，出現任何一項，請立即前往急診：',
  );

  const borders = await page.locator('.care-box').evaluateAll((boxes) =>
    boxes.map((box) => {
      const style = getComputedStyle(box);
      return `${style.borderTopWidth} ${style.borderTopStyle}`;
    }),
  );
  expect(new Set(borders).size).toBe(borders.length); // 黑白列印時仍然可以分辨
});

/** 第二欄的文字離欄間分隔線幾個字寬。圓點畫在文字左側約一個字寬內，太近時會壓在線上 */
async function bulletSpace(page: Page) {
  await page.emulateMedia({ media: 'print' });
  const space = await page.locator('.handout .care-box ul').evaluateAll((lists) => {
    const list = lists.find((item) => getComputedStyle(item).columnCount === '2')!;
    const style = getComputedStyle(list);
    const box = list.getBoundingClientRect();
    const [left, right] = [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
    const line = box.left + left + (box.width - left - right) / 2;
    const second = Math.max(...[...list.children].map((item) => item.getBoundingClientRect().left));
    return (second - line) / parseFloat(style.fontSize);
  });
  await page.emulateMedia({ media: null });
  return space;
}

test('內容較多時先改成兩欄，再縮小字級，仍然放在一張 A4', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '只有 Chromium 可以在測試中產生 PDF');
  await page.goto('articles/sample-second/handout/');
  const size = () =>
    page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue('--handout-size')));
  const columns = async (media: 'print' | null) => {
    await page.emulateMedia({ media });
    const counts = await page
      .locator('.handout .care-box ul')
      .evaluateAll((lists) => lists.map((list) => getComputedStyle(list).columnCount));
    await page.emulateMedia({ media: null }); // 下一次開啟頁面時，要和真實情況一樣從螢幕開始
    return counts;
  };
  expect(await size()).toBe(12);
  expect(new Set(await columns('print'))).toEqual(new Set(['auto']));

  // 逐次增加，直到改成兩欄：字級不變，短的清單與螢幕閱讀都維持一欄
  let items = 0;
  const addUntil = async (isDone: () => Promise<boolean>) => {
    while (items < 120) {
      items += 4;
      await page.unrouteAll();
      await openLongHandout(page, items);
      if (await isDone()) return;
    }
  };
  await addUntil(async () => (await columns('print')).includes('2'));
  expect(await size()).toBe(12);
  expect((await columns('print')).filter((count) => count === '2')).toHaveLength(1);
  expect(await bulletSpace(page)).toBeGreaterThan(1.2);
  expect(new Set(await columns(null))).toEqual(new Set(['auto']));
  expect(await printedPages(page)).toHaveLength(1);

  // 繼續增加，直到字級開始縮小
  await addUntil(async () => (await size()) < 12);
  expect(await size()).toBeLessThan(12);
  expect(await size()).toBeGreaterThanOrEqual(10);
  expect(await printedPages(page)).toHaveLength(1);
});

test('縮到最小仍然放不下時接到第二頁，不會裁掉內容', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '只有 Chromium 可以在測試中產生 PDF');
  await openLongHandout(page, 120);
  expect((await printedPages(page)).length).toBeGreaterThan(1);
  expect(await smallestPrintedFont(page)).toBeGreaterThanOrEqual(9.99);
  const clipped = await page.locator('.handout, .handout *').evaluateAll((elements) =>
    elements.filter((element) => getComputedStyle(element).overflowY !== 'visible' && !element.closest('svg')).length,
  );
  expect(clipped).toBe(0);
});

test('沒有 JavaScript 時仍然可以閱讀與列印', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto('articles/sample-second/handout/');
  await expect(page.locator('[data-handout-danger] li')).toHaveCount(7);
  await expect(page.getByRole('link', { name: '看完整文章' })).toBeVisible();
  await context.close();
});

test('可以從文章開啟單張，再列印或回到完整文章', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => (document.documentElement.dataset.printed = 'yes');
  });
  await page.goto('articles/sample-approved/');
  await page.getByRole('link', { name: '列印一頁重點' }).click();
  await expect(page).toHaveURL(/\/articles\/sample-approved\/handout\/$/);

  await page.getByRole('button', { name: '列印' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await page.getByRole('link', { name: '看完整文章' }).click();
  await expect(page).toHaveURL(/\/articles\/sample-approved\/$/);
});

test('未核准的文章沒有單張，也不會出現在 QR code 總覽', async ({ page }) => {
  for (const slug of ['hidden-draft', 'hidden-pending', 'hidden-approved-unpublished', 'hidden-archived']) {
    expect((await page.goto(`articles/${slug}/handout/`))?.status()).toBe(404);
  }
  await page.goto('qr-sheet/');
  await expect(page.locator('body')).not.toContainText('隱藏');
});

test('QR code 總覽列出所有公開文章，列印時每個至少 25mm，而且可以掃描', async ({ page }) => {
  await page.goto('qr-sheet/');
  await expect(page.locator('.qr-item__title')).toHaveText(['測試發燒', '測試腸胃炎', '範例指引']);

  // 列印時的版面寬度是 A4，不是手機螢幕的寬度
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: 'print' });
  for (const [index, slug] of articles.entries()) {
    const code = page.locator('.qr-item__code').nth(index);
    expect(decode(await code.screenshot())).toBe(articleUrl(slug));

    // 圖片四周各有 4 格空白，扣除之後才是 QR code 的大小
    const size = await code.locator('svg').evaluate((svg: SVGSVGElement) => {
      const modules = svg.viewBox.baseVal.width;
      return (svg.getBoundingClientRect().width * (modules - 8)) / modules;
    });
    expect(size / (96 / 25.4)).toBeGreaterThanOrEqual(25);
  }
});

test('QR code 總覽每張 A4 印 12 個', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', '只有 Chromium 可以在測試中產生 PDF');
  await page.goto('qr-sheet/');
  // 複製現有的項目，模擬 12 篇以上的文章
  await page.evaluate(() => {
    const first = document.querySelector('.qr-page')!;
    const grid = first.querySelector('.qr-grid')!;
    const item = grid.firstElementChild!;
    item.querySelector('.qr-item__title')!.textContent = '比較長的測試病名與測試說明文字';
    grid.replaceChildren(...Array.from({ length: 12 }, () => item.cloneNode(true)));
    first.after(first.cloneNode(true), first.cloneNode(true));
  });
  expect(await printedPages(page)).toEqual(Array(3).fill([595, 842]));
});
