import { describe, expect, test } from 'vitest';
import { compareArticles, compareVersions, parseVersion, type ArticleVersion } from '../../scripts/check-history.ts';

const article = (overrides: Partial<ArticleVersion> = {}): ArticleVersion => ({
  slug: 'croup',
  aliases: [],
  version: '1.0.0',
  reviewStatus: 'approved',
  reviewedAt: '2026-01-01',
  published: true,
  body: '內容',
  ...overrides,
});

describe('網址不可以失效', () => {
  test('刪除公開過的文章會被擋下', () => {
    expect(compareArticles([article()], [])).toHaveLength(1);
  });

  test('改網址時保留舊網址就可以通過', () => {
    expect(compareArticles([article()], [article({ slug: 'new-croup', aliases: ['croup'] })])).toEqual([]);
    expect(compareArticles([article()], [article({ slug: 'new-croup' })])).toHaveLength(1);
  });

  test('舊網址也必須一直保留', () => {
    expect(compareArticles([article({ aliases: ['old'] })], [article()])).toHaveLength(1);
  });

  test('封存文章不算失效，也不需要更新版本', () => {
    expect(compareArticles([article()], [article({ reviewStatus: 'archived' })])).toEqual([]);
  });

  test('從未公開的文章可以刪除', () => {
    expect(compareArticles([article({ published: false })], [])).toEqual([]);
  });
});

test('只換插圖、沒有修改文字時，也必須更新版本', () => {
  const source = `---\nslug: croup\nversion: 1.0.0\nreviewStatus: approved\nreviewedAt: 2026-01-01\npublished: true\n---\n\n${'!'}[替代文字](figure:sample "圖說")\n`;
  const read: string[] = [];
  const parse = (svg: string) => parseVersion(source, (id) => (read.push(id), svg));
  expect(compareArticles([parse('舊圖')], [parse('舊圖')])).toEqual([]);
  expect(compareArticles([parse('舊圖')], [parse('新圖')])).toHaveLength(1);
  expect(new Set(read)).toEqual(new Set(['sample']));
});

describe('修改內容必須更新版本', () => {
  test('沒有修改', () => {
    expect(compareArticles([article()], [article()])).toEqual([]);
  });

  test('修改內容但沒有更新版本', () => {
    expect(compareArticles([article()], [article({ body: '新內容' })])).toHaveLength(1);
  });

  test('修改內容並更新版本', () => {
    const revised = article({ body: '新內容', version: '1.1.0', reviewedAt: '2026-02-01' });
    expect(compareArticles([article()], [revised])).toEqual([]);
  });

  test('更改網址時順便修改內容，也必須更新版本', () => {
    const renamed = { slug: 'new-croup', aliases: ['croup'], body: '新內容' };
    expect(compareArticles([article()], [article(renamed)])).toHaveLength(1);
    expect(compareArticles([article()], [article({ ...renamed, version: '1.1.0' })])).toEqual([]);
  });

  test('審閱日期不可以倒退', () => {
    const revised = article({ body: '新內容', version: '1.1.0', reviewedAt: '2025-12-31' });
    expect(compareArticles([article()], [revised])).toHaveLength(1);
  });
});

test('版本比較以數字大小為準', () => {
  expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
  expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
  expect(compareVersions('1.0.0', '2.0.0')).toBeLessThan(0);
});

test('front matter 的修改也算內容修改', () => {
  const source = (summary: string) =>
    `---\nslug: croup\nsummary: ${summary}\nversion: 1.0.0\nreviewStatus: approved\nreviewedAt: 2026-01-01\npublished: true\n---\n\n內容\n`;
  const [before, after] = [parseVersion(source('舊摘要')), parseVersion(source('新摘要'))];
  expect(before.reviewedAt).toBe('2026-01-01');
  expect(compareArticles([before], [after])).toHaveLength(1);
});
