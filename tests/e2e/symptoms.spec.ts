import { expect, test } from '@playwright/test';

const heading = { name: '您現在擔心什麼？' };

test('首頁只列出已公開文章的症狀，一篇直接連到文章，兩篇以上連到症狀頁', async ({ page }) => {
  await page.goto('./');
  const section = page.getByRole('region', heading);
  await expect(section).toContainText('這裡只幫您找到文章，不能判斷孩子的病情。');

  const links = section.getByRole('link');
  await expect(links).toHaveText(['發燒', '嘔吐或拉肚子', '起疹子']);
  await expect(links.nth(0)).toHaveAttribute('href', /\/symptoms\/fever\/$/);
  await expect(links.nth(1)).toHaveAttribute('href', /\/articles\/sample-second\/$/);
  await expect(links.nth(2)).toHaveAttribute('href', /\/articles\/sample-approved\/$/);
});

test('症狀入口排在搜尋欄之後、疾病卡片之前', async ({ page }) => {
  await page.goto('./');
  const top = async (name: string) => (await page.getByRole('heading', { name }).boundingBox())!.y;
  const search = (await page.getByLabel('搜尋疾病或症狀').boundingBox())!;
  expect(await top(heading.name)).toBeGreaterThan(search.y + search.height);
  expect(await top(heading.name)).toBeLessThan(await top('常見疾病'));
});

test('手機一排兩個，點擊範圍至少 44px', async ({ page, isMobile }) => {
  await page.goto('./');
  const boxes = await page.locator('.symptom').evaluateAll((links) =>
    links.map((link) => {
      const { top, width, height } = link.getBoundingClientRect();
      return { top, width, height };
    }),
  );
  for (const { width, height } of boxes) {
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  if (isMobile) {
    expect(boxes[1]!.top).toBe(boxes[0]!.top);
    expect(boxes[2]!.top).toBeGreaterThan(boxes[0]!.top);
  }
});

test('症狀頁先提醒緊急時撥打 119，再列出文章，不會出現未核准的文章', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 560 });
  await page.goto('./');
  await page.getByRole('region', heading).getByRole('link', { name: '發燒' }).click();
  await expect(page).toHaveURL(/\/symptoms\/fever\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('發燒');
  await expect(page.getByText('請立即撥打 119，或前往最近的急診。')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('main')).toContainText('這裡只幫您找到文章，不能判斷孩子的病情。');

  // 測試腸胃炎把發燒填在第一個，所以排在前面
  await expect(page.locator('.card__title')).toHaveText(['測試腸胃炎', '測試發燒']);
  await expect(page.locator('main')).not.toContainText('隱藏');
});

test('只有未核准文章的症狀，以及只有一篇文章的症狀，都沒有症狀頁', async ({ page }) => {
  for (const id of ['seizure', 'swallow', 'newborn', 'pee', 'rash', 'vomit']) {
    expect((await page.goto(`symptoms/${id}/`))?.status(), id).toBe(404);
  }
});
