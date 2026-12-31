import { expect, test, type Locator } from '@playwright/test';

const article = 'articles/sample-approved/';

test('掃描 QR code 後，第一個畫面就看得到病名、摘要與就醫提醒', async ({ page }) => {
  await page.goto(article);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('測試發燒');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Sample Approved Article');
  await expect(page.locator('.article-header__summary')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.article-lead')).toContainText('最後更新');

  const danger = page.getByRole('link', { name: '哪些情況需要立即就醫？' });
  await expect(danger).toBeInViewport({ ratio: 1 });
  await danger.click();
  await expect(page.locator('#when-to-seek-care')).toBeInViewport();
  await expect(page.locator('.callout--danger')).toBeInViewport();
});

test('較小的手機扣除瀏覽器工具列後，仍然不用捲動就看得到就醫提醒', async ({ page }) => {
  for (const viewport of [
    { width: 375, height: 553 },
    { width: 360, height: 560 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto(article);
    // 摘要寫到長度上限（90 字）時也一樣
    await page
      .locator('.article-header__summary')
      .evaluate((summary) => (summary.textContent = '測'.repeat(90)));
    await expect(page.getByRole('link', { name: '哪些情況需要立即就醫？' })).toBeInViewport({ ratio: 1 });
  }
});

test('適用限制排在重點之前，家長才不會略過', async ({ page }) => {
  await page.goto(article);
  const top = async (locator: Locator) => (await locator.boundingBox())!.y;
  const scope = page.locator('.article-header').getByText('適用限制');
  expect(await top(scope)).toBeLessThan(await top(page.getByRole('heading', { name: '先看重點' })));
});

test('內文字級與行距適合手機閱讀', async ({ page }) => {
  await page.goto(article);
  const [fontSize, lineHeight] = await page
    .locator('.prose p')
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return [parseFloat(style.fontSize), parseFloat(style.lineHeight)];
    });
  expect(fontSize).toBeGreaterThanOrEqual(17);
  expect(lineHeight! / fontSize!).toBeGreaterThanOrEqual(1.7);
});

test('文章資訊與目錄完整，引用可以連到參考資料', async ({ page }) => {
  await page.goto(article);
  await expect(page.locator('.article-info')).toContainText('Erich醫師');
  await expect(page.locator('.article-info')).toContainText('已由醫師審閱並核准');
  await expect(page.locator('.toc a')).toHaveCount(8);

  await page.getByRole('link', { name: '參考資料 1' }).first().click();
  await expect(page).toHaveURL(/#ref-1$/);
  await expect(page.locator('#ref-1')).toBeInViewport();
});

test('指引類文章的目錄使用自訂標題，每一項都能連到該段落', async ({ page }) => {
  await page.goto('articles/sample-guide/');
  const links = page.locator('.toc a');
  await expect(links).toHaveText([
    '範例段落一要準備什麼',
    '範例段落二的標題刻意寫得比較長，用來確認目錄可以換行',
    '常見問題',
    '範例段落四',
    '何時就醫',
    '參考資料',
    '文章資訊',
  ]);
  await expect(links.nth(3)).toHaveAttribute('href', '#section-4');
  await links.nth(3).click();
  await expect(page.getByRole('heading', { name: '範例段落四' })).toBeInViewport();

  await page.getByRole('link', { name: '哪些情況需要立即就醫？' }).click();
  await expect(page.locator('.callout--danger')).toBeInViewport();
});

test('只有疾病文章會標示成疾病，首頁說明的六個問題也只指疾病文章', async ({ page }) => {
  const subject = async (slug: string) => {
    await page.goto(`articles/${slug}/`);
    const json = await page.locator('script[type="application/ld+json"]').textContent();
    return JSON.parse(json!)['@graph'][0].about;
  };
  expect(await subject('sample-approved')).toMatchObject({ '@type': 'MedicalCondition', name: '測試發燒' });
  expect(await subject('sample-guide')).toMatchObject({ '@type': 'Thing', name: '範例指引' });

  await page.goto('./');
  await expect(page.getByRole('heading', { name: '每篇疾病筆記都會回答' })).toBeVisible();
});

test('引用編號緊接在句尾，不會單獨換到下一行', async ({ page }) => {
  await page.goto(article);
  // 逐步改變內文寬度，讓每個句子在不同位置換行
  const separated = await page.locator('.prose').evaluate((prose: HTMLElement) => {
    const found: string[] = [];
    for (let width = 160; width <= 360; width += 4) {
      prose.style.width = `${width}px`;
      for (const marker of prose.querySelectorAll('.cite')) {
        let text = marker.previousSibling;
        while (text && !(text instanceof Text)) text = text.lastChild;
        if (!text) continue;
        const range = document.createRange();
        range.setStart(text, text.length - 1);
        range.setEnd(text, text.length);
        if (marker.getBoundingClientRect().left < range.getBoundingClientRect().left) {
          found.push(`寬度 ${width}px：${text.data.slice(-10)}`);
        }
      }
    }
    return found;
  });
  expect(separated).toEqual([]);
});

test('以時間開頭的病程清單顯示成時間軸，文字與清單結構不變', async ({ page }) => {
  await page.goto(article);
  const section = page.locator('section', { has: page.locator('#natural-course') });
  const lists = section.getByRole('list');
  await expect(lists).toHaveCount(2);

  const timeline = lists.first();
  await expect(timeline).toHaveClass('timeline');
  await expect(timeline.getByRole('listitem')).toHaveCount(3);
  await expect(timeline.getByRole('listitem').nth(1)).toHaveText('接下來 1–2 週：範例時程乙。');
  await expect(timeline.locator('.timeline__time')).toHaveText([
    '第 1–3 天：',
    '接下來 1–2 週：',
    '3 週後（範例補充）：',
  ]);

  // 只有部分項目以時間開頭的清單，維持一般的項目符號
  await expect(lists.nth(1)).not.toHaveClass(/timeline/);
  await expect(lists.nth(1)).toHaveCSS('list-style-type', 'disc');
});

test('時間軸的圓點與直線在列印、高對比與放大文字時都還在', async ({ page }) => {
  await page.goto(article);
  const marks = () =>
    page.locator('.timeline > li').first().evaluate((item) => {
      const [dot, line] = ['::before', '::after'].map((name) => getComputedStyle(item, name));
      const text = item.querySelector('.timeline__time')!.getBoundingClientRect();
      return {
        dot: parseFloat(dot!.borderLeftWidth) > 0 && dot!.borderLeftStyle === 'solid',
        line: parseFloat(line!.borderLeftWidth) > 0 && parseFloat(line!.height) > 0,
        // 圓點的右緣不會碰到文字
        gap: text.left - item.getBoundingClientRect().left - parseFloat(dot!.width),
      };
    });
  await page.emulateMedia({ media: 'print' });
  expect(await marks()).toMatchObject({ dot: true, line: true });
  await page.emulateMedia({ media: 'screen', forcedColors: 'active' });
  expect(await marks()).toMatchObject({ dot: true, line: true });
  await page.emulateMedia({ media: 'screen', forcedColors: null });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  expect(await marks()).toMatchObject({ dot: true, line: true });
  expect((await marks()).gap).toBeGreaterThan(8);
});

test('插圖直接放在網頁，有替代文字與圖說，id 不會重複', async ({ page }) => {
  await page.goto(article);
  const figures = page.locator('.prose .figure');
  await expect(figures).toHaveCount(2);
  await expect(page.getByRole('img', { name: '第一張範例插圖的替代文字' })).toBeVisible();
  await expect(figures.nth(1).locator('figcaption')).toHaveText('第二張範例插圖的圖說');
  await expect(page.locator('body')).not.toContainText('只在檔案裡的標題');

  const { ids, box } = await page.evaluate(() => ({
    ids: [...document.querySelectorAll('[id]')].map(({ id }) => id),
    box: document.querySelector('.figure svg')!.getBoundingClientRect().toJSON(),
  }));
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  expect(ids).toEqual(expect.arrayContaining(['figure-1-arrow', 'figure-2-arrow']));
  // 依照 viewBox 的比例縮放，深色線條一律有白底
  expect(box.width / box.height).toBeCloseTo(120 / 90, 1);
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(page.locator('.figure svg').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');

  await page.goto('articles/sample-second/');
  await expect(page.getByRole('img', { name: '第一張範例插圖的替代文字' })).toBeVisible();
});

test('表格太寬時只在表格內捲動', async ({ page }) => {
  await page.goto(article);
  const region = page.getByRole('region', { name: '表格' });
  await expect(region).toBeVisible();
  const { container, viewport } = await region.evaluate((element) => ({
    container: element.getBoundingClientRect().right,
    viewport: document.documentElement.clientWidth,
  }));
  expect(container).toBeLessThanOrEqual(viewport);
});

test('舊網址會自動轉到新網址，已印出的 QR code 不會失效', async ({ page }) => {
  await page.goto('articles/sample-old-address/');
  await expect(page).toHaveURL(/\/articles\/sample-approved\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('測試發燒');
});

test('未核准的文章網址顯示說明頁，不會洩漏內容', async ({ page }) => {
  for (const slug of ['hidden-draft', 'hidden-pending', 'hidden-approved-unpublished', 'hidden-archived']) {
    const response = await page.goto(`articles/${slug}/`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('找不到這個頁面');
    await expect(page.locator('body')).not.toContainText('隱藏');
  }
});

test('搜尋引擎與社群分享的資料只使用公開名稱', async ({ page }) => {
  await page.goto(article);
  await expect(page.locator('meta[name="author"]')).toHaveAttribute('content', 'Erich醫師');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:.*\/og-image\.png$/);

  const json = await page.locator('script[type="application/ld+json"]').textContent();
  const [medicalPage] = JSON.parse(json!)['@graph'];
  expect(medicalPage.author).toEqual({ '@type': 'Person', name: 'Erich醫師' });
  expect(medicalPage.reviewedBy).toEqual({ '@type': 'Person', name: 'Erich醫師' });
  expect(json).not.toMatch(/affiliation|worksFor|hasCredential|medicalSpecialty|jobTitle/);
});

test('只用鍵盤也能操作：先出現「跳到主要內容」', async ({ page, isMobile }) => {
  test.skip(isMobile, '手機沒有實體鍵盤');
  await page.goto(article);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: '跳到主要內容' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});
