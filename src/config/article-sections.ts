/**
 * 疾病文章的固定架構
 *
 * 前六段由作者在 Markdown 撰寫，標題文字與順序必須完全一致。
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

export const articleSections = [...writtenSections, ...generatedSections];

export type SectionId = (typeof articleSections)[number]['id'];

export const FAQ_SECTION_ID = 'faq' satisfies SectionId;
export const DANGER_SECTION_ID = 'when-to-seek-care' satisfies SectionId;
