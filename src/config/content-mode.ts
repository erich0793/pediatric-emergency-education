/**
 * 內容模式決定「讀哪些資料夾」與「是否只顯示已核准文章」。
 * sources 是疾病文章的資料夾，notes 是閱讀筆記的資料夾。
 *
 * production  正式網站。只讀公開資料夾，只輸出已核准且發布的文章。
 * review      醫師審稿預覽。額外讀取 private/ 的草稿，會標示「待審稿」，只能在自己的電腦使用。
 * fixtures    自動化測試。讀取測試用假文章，發布規則與正式網站完全相同。
 */
export const contentModes = {
  production: {
    sources: ['src/content/articles'],
    notes: ['src/content/notes'],
    outDir: './dist',
    showUnapproved: false,
  },
  review: {
    sources: ['src/content/articles', 'private/articles'],
    notes: ['src/content/notes', 'private/notes'],
    outDir: './dist-review',
    showUnapproved: true,
  },
  fixtures: {
    sources: ['tests/fixtures/articles'],
    notes: ['tests/fixtures/notes'],
    outDir: './dist-fixtures',
    showUnapproved: false,
  },
} as const;

export type ContentMode = keyof typeof contentModes;

/** 出現在審稿預覽每一頁的字樣；正式輸出若含有這段文字，檢查會失敗。 */
export const REVIEW_WATERMARK = '待審稿預覽：內容尚未經醫師核准，請勿分享或作為醫療參考';

type Environment = Record<string, string | undefined>;

export function resolveContentMode(env: Environment = process.env): ContentMode {
  const value = env.CONTENT_MODE?.trim() || 'production';
  if (!Object.hasOwn(contentModes, value)) {
    throw new Error(
      `CONTENT_MODE 只能是 ${Object.keys(contentModes).join('、')}，目前是：${value}`,
    );
  }
  const mode = value as ContentMode;
  if (mode === 'review' && env.GITHUB_ACTIONS) {
    throw new Error('審稿預覽模式包含未核准內容，不得在 GitHub Actions 執行。');
  }
  return mode;
}
