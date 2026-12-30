/** 測試用的合格文章資料，各測試只覆寫自己關心的欄位 */
export function articleData(overrides: Record<string, unknown> = {}) {
  return {
    title: '測試疾病',
    englishTitle: 'Test Disease',
    slug: 'test-disease',
    summary: '這是測試用的摘要。',
    category: 'other',
    tags: ['測試'],
    ageGroup: '測試用',
    scopeNote: '測試用',
    keyPoints: ['重點一', '重點二', '重點三'],
    author: 'Erich醫師',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-02',
    version: '1.0.0',
    reviewStatus: 'pending_review',
    reviewedAt: null,
    reviewer: null,
    published: false,
    references: [reference()],
    ...overrides,
  };
}

export function approvedData(overrides: Record<string, unknown> = {}) {
  return articleData({
    reviewStatus: 'approved',
    reviewedAt: '2026-01-02',
    reviewer: 'Erich醫師',
    published: true,
    ...overrides,
  });
}

export function reference(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ref-one',
    title: 'Test reference',
    source: '測試機構',
    year: 2026,
    url: 'https://example.com/',
    accessedAt: '2026-01-01',
    verified: true,
    ...overrides,
  };
}

/** 指引類文章（kind: guide）的合格內文 */
export const validGuideBody = `## 自訂標題一？

說明文字。 [@ref-one]

## 自訂標題二

說明文字。

## 家長常見問題

### 測試問題？

**簡短結論。** 解釋。

## 哪些情況需要立即就醫？

> [!CAUTION]
> 測試警訊 [@ref-one]
`;

export const validBody = `## 這是什麼疾病？

說明文字。 [@ref-one]

## 為什麼會出現這些症狀？

說明文字。

## 疾病通常如何發展？

說明文字。

## 醫師通常如何處理？

說明文字。

## 家長常見問題

### 測試問題？

**簡短結論。** 解釋。

## 哪些情況需要立即就醫？

> [!CAUTION]
> 測試警訊 [@ref-one]
`;
