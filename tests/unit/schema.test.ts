import { describe, expect, test } from 'vitest';
import { articleSchema, isPublishable, REVIEW_STATUSES } from '../../src/lib/articles/schema.ts';
import { approvedData, articleData, reference } from '../support/article.ts';

function problems(data: unknown): string[] {
  const result = articleSchema.safeParse(data);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('發布規則', () => {
  const combinations = REVIEW_STATUSES.flatMap((reviewStatus) =>
    [true, false].map((published) => ({ reviewStatus, published })),
  );

  test.each(combinations)('$reviewStatus 且 published=$published', (article) => {
    const expected = article.reviewStatus === 'approved' && article.published;
    expect(isPublishable(article)).toBe(expected);
  });
});

describe('審核狀態', () => {
  test('待審稿與已核准的文章都能通過格式檢查', () => {
    expect(problems(articleData())).toEqual([]);
    expect(problems(approvedData())).toEqual([]);
  });

  test.each(['draft', 'pending_review'])('%s 不可以設定為發布', (reviewStatus) => {
    expect(problems(articleData({ reviewStatus, published: true }))).toContain(
      `狀態是 ${reviewStatus}，published 必須是 false`,
    );
  });

  test('尚未核准的文章不可以填寫審閱者', () => {
    expect(problems(articleData({ reviewer: 'Erich醫師' }))).toHaveLength(1);
  });

  test('核准必須有審閱者與審閱日期', () => {
    expect(problems(approvedData({ reviewer: null, reviewedAt: null }))).toEqual([
      '已核准的文章必須填寫審閱者',
      '已核准的文章必須填寫審閱日期',
    ]);
  });

  test('審閱之後又修改內容，核准就失效', () => {
    expect(problems(approvedData({ updatedAt: '2026-01-03' }))).toEqual([
      '文章在審閱之後又修改過，必須重新審閱才能維持 approved',
    ]);
  });

  test('有待查證的參考資料時不可以核准', () => {
    const references = [reference({ verified: false })];
    expect(problems(articleData({ references }))).toEqual([]);
    expect(problems(approvedData({ references }))).toEqual([
      '仍有待查證的參考資料，不可核准：ref-one',
    ]);
  });
});

describe('作者隱私', () => {
  test.each(['author', 'reviewer'])('%s 只接受公開名稱，錯誤訊息不會洩漏填入的內容', (field) => {
    const messages = problems(approvedData({ [field]: '某個真實姓名' }));
    expect(messages).toHaveLength(1);
    expect(messages[0]).not.toContain('某個真實姓名');
  });

  test('不接受未定義的欄位，避免夾帶其他資訊', () => {
    expect(problems(articleData({ hospital: '測試' }))).toHaveLength(1);
  });
});

describe('參考資料', () => {
  test('沒有標示年份時填 null，不可以省略', () => {
    expect(problems(articleData({ references: [reference({ year: null })] }))).toEqual([]);
    expect(problems(articleData({ references: [reference({ year: undefined })] }))).toEqual([
      '文獻年份必須是數字，沒有標示時填 null',
    ]);
  });

  test('至少要有網址或 DOI，而且網址必須是 https', () => {
    expect(problems(articleData({ references: [reference({ url: undefined })] }))).toEqual([
      '文獻至少要有 url 或 doi',
    ]);
    expect(
      problems(articleData({ references: [reference({ url: undefined, doi: '10.1000/test.1' })] })),
    ).toEqual([]);
    expect(
      problems(articleData({ references: [reference({ url: 'http://example.com/' })] })),
    ).toHaveLength(1);
  });

  test('代號不可以重複', () => {
    expect(problems(articleData({ references: [reference(), reference()] }))).toEqual([
      '參考資料 id 重複：ref-one',
    ]);
  });
});

describe('文章類型', () => {
  test('沒有填寫時是疾病文章，也可以填 guide', () => {
    expect(articleSchema.parse(articleData()).kind).toBe('disease');
    expect(problems(articleData({ kind: 'guide' }))).toEqual([]);
  });

  test('不接受其他類型', () => {
    expect(problems(articleData({ kind: '指引' }))).toEqual(['kind 只能是 disease、guide']);
  });

  test('指引類文章的審核與發布規則相同', () => {
    expect(problems(articleData({ kind: 'guide', published: true }))).toContain(
      '狀態是 pending_review，published 必須是 false',
    );
    expect(problems(approvedData({ kind: 'guide', updatedAt: '2026-01-03' }))).toEqual([
      '文章在審閱之後又修改過，必須重新審閱才能維持 approved',
    ]);
  });
});

describe('症狀代號', () => {
  test('可以省略，也可以填 1 到 4 個', () => {
    expect(articleSchema.parse(articleData()).symptoms).toEqual([]);
    expect(problems(articleData({ symptoms: ['fever', 'cough', 'vomit', 'tummy'] }))).toEqual([]);
  });

  test.each([
    ['不存在的代號', ['unknown'], 'symptoms 只能是'],
    ['直接填中文', ['發燒'], 'symptoms 只能是'],
    ['超過 4 個', ['fever', 'cough', 'vomit', 'tummy', 'rash'], 'symptoms 最多 4 個'],
    ['重複', ['fever', 'fever'], 'symptoms 不可重複'],
  ])('%s 會被擋下', (_, symptoms, message) => {
    expect(problems(articleData({ symptoms })).join()).toContain(message);
  });
});

describe('基本欄位', () => {
  test.each([
    ['slug 含大寫', { slug: 'Croup' }],
    ['slug 含中文', { slug: '哮吼' }],
    ['不存在的分類', { category: 'unknown' }],
    ['不存在的日期', { createdAt: '2026-02-30' }],
    ['更新日期早於建立日期', { updatedAt: '2025-12-31' }],
    ['摘要太長', { summary: '字'.repeat(91) }],
    ['重點太少', { keyPoints: ['一', '二'] }],
    ['版本格式錯誤', { version: '1.0' }],
    ['aliases 包含目前的網址', { aliases: ['test-disease'] }],
  ])('%s 會被擋下', (_, overrides) => {
    expect(problems(articleData(overrides)).length).toBeGreaterThan(0);
  });

  test('YAML 自動轉換的日期會還原成同一天', () => {
    const data = articleSchema.parse(articleData({ createdAt: new Date('2026-01-01') }));
    expect(data.createdAt).toBe('2026-01-01');
  });
});
