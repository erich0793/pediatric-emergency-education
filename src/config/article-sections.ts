/**
 * 文章的固定架構
 *
 * 疾病文章（kind: disease）的前六段由作者在 Markdown 撰寫，標題文字與順序必須完全一致。
 * 指引類文章（kind: guide）可以自訂大標題，只有最後一段固定，規則見下方的 guideRules。
 * 「參考資料」與「文章資訊」由網站依 front matter 自動產生，不需要自己寫。
 *
 * id 是文章內的錨點，例如 /articles/croup/#when-to-seek-care，設定後請勿更改。
 * label 是目錄使用的短標籤，固定四個字，手機上才能排成兩列。
 */
export const writtenSections = [
  { id: 'what-is-it', heading: '這是什麼疾病？', label: '認識疾病' },
  { id: 'why-symptoms', heading: '為什麼會出現這些症狀？', label: '症狀原因' },
  { id: 'natural-course', heading: '疾病通常如何發展？', label: '病程發展' },
  { id: 'treatment', heading: '醫師通常如何處理？', label: '醫療處理' },
  { id: 'faq', heading: '家長常見問題', label: '常見問題' },
  { id: 'when-to-seek-care', heading: '哪些情況需要立即就醫？', label: '何時就醫' },
] as const;

export const generatedSections = [
  { id: 'references', heading: '參考資料', label: '參考資料' },
  { id: 'article-info', heading: '文章資訊', label: '文章資訊' },
] as const;

export type SectionId = (typeof writtenSections | typeof generatedSections)[number]['id'];

/** 這一段的清單以時間開頭時，會顯示成時間軸 */
export const COURSE_SECTION_ID = 'natural-course' satisfies SectionId;
export const FAQ_SECTION_ID = 'faq' satisfies SectionId;
export const DANGER_SECTION_ID = 'when-to-seek-care' satisfies SectionId;

/**
 * 文章類型
 *
 * disease  介紹一種疾病，使用固定的六個大標題。沒有填寫時就是這一種。
 * guide    不是疾病的主題，例如就醫前的準備。只有大標題的規則不同，其他檢查、審核與發布規則完全相同。
 */
export const articleKinds = ['disease', 'guide'] as const;
export type ArticleKind = (typeof articleKinds)[number];

/** 指引類文章的大標題數量，包含固定的最後一段 */
export const guideRules = { minSections: 3, maxSections: 8 } as const;

export interface ArticleSection {
  id: string;
  heading: string;
  /** 目錄使用的短標籤 */
  label: string;
}

/**
 * 依照內文大標題的順序，算出每一段的錨點與目錄標籤。
 *
 * 固定標題使用固定的錨點；自訂標題使用 section-1、section-2……，數字是它在文章中的位置。
 * 內文檢查、頁面、目錄與搜尋都使用這個函式，連結才會一致。
 */
export function identifySections(headings: readonly string[]): ArticleSection[] {
  return headings.map(
    (heading, index) =>
      writtenSections.find((section) => section.heading === heading) ?? {
        id: `section-${index + 1}`,
        heading,
        label: heading.replace(/[？?！!。]+$/, ''),
      },
  );
}
