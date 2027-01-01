import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** 每一頁在每一種裝置都要符合的基本要求 */
const pages = [
  ['首頁', './'],
  ['疾病列表', 'articles/'],
  ['症狀頁', 'symptoms/fever/'],
  ['文章', 'articles/sample-approved/'],
  ['文章（MDX）', 'articles/sample-second/'],
  ['指引類文章', 'articles/sample-guide/'],
  ['一頁單張', 'articles/sample-approved/handout/'],
  ['一頁單張（三種就醫等級）', 'articles/sample-second/handout/'],
  ['QR code 總覽', 'qr-sheet/'],
  ['閱讀筆記列表', 'notes/'],
  ['閱讀筆記', 'notes/sample-note/'],
  ['關於', 'about/'],
  ['使用聲明', 'disclaimer/'],
  ['隱私說明', 'privacy/'],
  ['找不到頁面', '404.html'],
] as const;

for (const [name, url] of pages) {
  test.describe(name, () => {
    test('版面沒有溢出、重疊或過小的按鈕', async ({ page }) => {
      await page.goto(url);
      expect(await layoutProblems(page)).toEqual([]);
    });

    test('文字放大到 200% 時仍然不需要左右捲動', async ({ page }) => {
      await page.goto(url);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      expect(await horizontalOverflow(page)).toBe(0);
    });

    test('符合 WCAG 2.2 AA 自動檢查', async ({ page }) => {
      await page.goto(url);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    });

    test('沒有錯誤、第三方連線、Cookie 或儲存資料', async ({ page, context, baseURL }) => {
      const errors: string[] = [];
      const external: string[] = [];
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('requestfailed', (request) => errors.push(`無法載入 ${request.url()}`));
      page.on('request', (request) => {
        if (!request.url().startsWith(baseURL!)) external.push(request.url());
      });

      await page.goto(url, { waitUntil: 'networkidle' });
      expect(errors).toEqual([]);
      expect(external).toEqual([]);
      expect(await context.cookies()).toEqual([]);
      expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
    });
  });
}

test('首頁與疾病列表先提醒緊急時撥打 119，搜尋欄也在第一個畫面', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 560 });
  for (const url of ['./', 'articles/']) {
    await page.goto(url);
    await expect(page.getByText('請立即撥打 119，或前往最近的急診。')).toBeInViewport({ ratio: 1 });
    await expect(page.getByLabel('搜尋疾病或症狀')).toBeInViewport({ ratio: 1 });
  }
});

test('閱讀筆記從首頁與頁尾進入，說明不是疾病衛教，也不會出現在疾病搜尋', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('搜尋疾病或症狀').fill('不存在的書');
  await expect(page.getByRole('status')).toContainText('找不到「不存在的書」');

  await page.getByRole('link', { name: '範例筆記：一本不存在的書' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('範例筆記：一本不存在的書');
  await expect(page.getByText('不是疾病衛教或醫療建議')).toBeVisible();
  await expect(page.getByRole('link', { name: '參考資料 1' })).toHaveAttribute('href', '#ref-1');

  await page.getByRole('contentinfo').getByRole('link', { name: '閱讀筆記' }).click();
  await expect(page).toHaveURL(/\/notes\/$/);
  await page.goto('notes/sample-old-note/');
  await expect(page).toHaveURL(/\/notes\/sample-note\/$/);
});

function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

async function layoutProblems(page: Page): Promise<string[]> {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const width = document.documentElement.clientWidth;
    const describe = (element: Element) =>
      `<${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}"> ${element.textContent?.trim().slice(0, 20)}`;
    const visible = (element: Element) =>
      element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      !element.closest('.visually-hidden, .skip-link');

    for (const element of document.querySelectorAll('body *')) {
      // 表格放在可以自行捲動的容器內
      if (!visible(element) || element.closest('.table-scroll table, svg')) continue;
      const box = element.getBoundingClientRect();
      if (box.width > 0 && (box.right > width + 0.5 || box.left < -0.5)) {
        found.push(`超出畫面：${describe(element)}`);
      }
      if (element instanceof HTMLImageElement && element.complete && element.naturalWidth === 0) {
        found.push(`圖片無法顯示：${element.src}`);
      }
    }

    // 句子中的連結屬於 WCAG 2.5.8 的例外；引用編號常常並排，仍然要檢查
    const isInSentence = (element: Element) =>
      element.closest('p, .references, dd') && !element.closest('.cite');
    const controls = [...document.querySelectorAll('a, button, input')].filter(
      (element) => visible(element) && !isInSentence(element),
    );
    const boxes = controls.map((element) => ({ element, box: element.getBoundingClientRect() }));
    for (const { element, box } of boxes) {
      if (box.width < 24 || box.height < 24) found.push(`點擊範圍太小：${describe(element)}`);
    }
    boxes.forEach(({ element, box }, index) => {
      for (const other of boxes.slice(index + 1)) {
        const overlaps =
          box.left < other.box.right - 1 &&
          other.box.left < box.right - 1 &&
          box.top < other.box.bottom - 1 &&
          other.box.top < box.bottom - 1;
        if (overlaps && !element.contains(other.element) && !other.element.contains(element)) {
          found.push(`按鈕重疊：${describe(element)} 與 ${describe(other.element)}`);
        }
      }
    });
    return found;
  });

  const overflow = await horizontalOverflow(page);
  return overflow > 0 ? [`頁面可以左右捲動 ${overflow}px`, ...problems] : problems;
}
