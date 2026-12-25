import { expect, test } from '@playwright/test';

test('輸入同義詞可以找到文章，並隱藏完整列表', async ({ page }) => {
  await page.goto('articles/');
  await page.getByLabel('搜尋疾病或症狀').fill('狗吠聲');
  await expect(page.getByRole('status')).toHaveText('找到 1 篇文章');
  await expect(page.locator('#all-articles')).toBeHidden();

  await page.locator('[data-search-results]').getByRole('link', { name: '測試發燒' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('測試發燒');

  await page.goBack();
  await expect(page.getByLabel('搜尋疾病或症狀')).toHaveValue('狗吠聲');
  await expect(page.getByRole('status')).toHaveText('找到 1 篇文章');
});

test('常見問題也可以搜尋，並直接連到該問題', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('搜尋疾病或症狀').fill('會出現在搜尋結果');
  await page.getByRole('link', { name: '常見問題：第一個測試問題會出現在搜尋結果嗎？' }).first().click();
  await expect(page).toHaveURL(/#faq-1$/);
  await expect(page.locator('#faq-1')).toBeInViewport();
});

test('顯示符合的原因，並直接連到就醫警訊', async ({ page }) => {
  await page.goto('articles/');
  const input = page.getByLabel('搜尋疾病或症狀');
  await input.fill('一直狗吠聲');
  await expect(page.locator('[data-search-results]')).toContainText('相關說法：狗吠聲');

  await input.fill('測試項目一');
  await page.getByRole('link', { name: '就醫警訊：測試項目一' }).first().click();
  await expect(page).toHaveURL(/\/articles\/sample-approved\/#when-to-seek-care$/);
  await expect(page.locator('.callout--danger')).toBeInViewport();
});

test('找不到時提供下一步，清空後恢復列表', async ({ page }) => {
  await page.goto('articles/');
  const input = page.getByLabel('搜尋疾病或症狀');
  await input.fill('不存在的疾病');
  await expect(page.getByRole('status')).toContainText('若您擔心孩子的狀況，請直接就醫');
  await input.fill('');
  await expect(page.getByRole('status')).toBeEmpty();
  await expect(page.locator('#all-articles')).toBeVisible();
});

test('未核准的文章搜尋不到', async ({ page }) => {
  await page.goto('articles/');
  await page.getByLabel('搜尋疾病或症狀').fill('隱藏');
  await expect(page.getByRole('status')).toContainText('找不到「隱藏」');
});

test('搜尋的內容不會傳送到任何伺服器', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (request) => urls.push(decodeURIComponent(request.url())));
  await page.goto('./');
  await page.getByLabel('搜尋疾病或症狀').fill('測試症狀');
  await expect(page.getByRole('status')).toHaveText('找到 1 篇文章');
  await page.reload();
  await expect(page.getByRole('status')).toHaveText('找到 1 篇文章');
  expect(urls.filter((url) => url.replace(/#.*/, '').includes('測試症狀'))).toEqual([]);
});

test('注音選字完成前不會搜尋', async ({ page }) => {
  await page.goto('articles/');
  const input = page.getByLabel('搜尋疾病或症狀');
  const type = (value: string, isComposing: boolean) =>
    input.evaluate(
      (element: HTMLInputElement, detail) => {
        element.value = detail.value;
        element.dispatchEvent(new InputEvent('input', { isComposing: detail.isComposing }));
        if (!detail.isComposing) element.dispatchEvent(new CompositionEvent('compositionend'));
      },
      { value, isComposing },
    );
  await type('ㄘㄜˋ', true);
  await expect(page.getByRole('status')).toBeEmpty();
  await type('測試', false);
  await expect(page.getByRole('status')).toHaveText('找到 2 篇文章');
});

test('索引無法下載時顯示說明，並保留完整列表', async ({ page }) => {
  await page.route('**/search-index.json', (route) => route.abort());
  await page.goto('articles/');
  await page.getByLabel('搜尋疾病或症狀').fill('發燒');
  await expect(page.getByRole('status')).toContainText('搜尋暫時無法使用');
  await expect(page.locator('#all-articles')).toBeVisible();
});

test.describe('沒有 JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('仍然可以瀏覽文章與開啟 QR code', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: '瀏覽疾病列表' }).click();
    await page.getByRole('link', { name: '測試發燒' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('測試發燒');
    await expect(page.getByRole('link', { name: '開啟這篇文章的 QR code 圖片' })).toBeVisible();
  });
});
