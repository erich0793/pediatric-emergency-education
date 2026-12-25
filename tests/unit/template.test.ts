import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { fillTemplate, setFields } from '../../scripts/article.ts';
import { scanArticles } from '../../src/lib/articles/scan.ts';

test('用模板建立的新文章，除了「待填寫」之外沒有其他問題', async () => {
  const template = await readFile(new URL('../../templates/article-template.md', import.meta.url), 'utf8');
  const root = await mkdtemp(path.join(tmpdir(), 'template-'));
  try {
    await mkdir(path.join(root, 'articles'));
    const article = fillTemplate(template, {
      title: '新疾病',
      englishTitle: 'New Disease: Type A',
      slug: 'new-disease',
      category: 'other',
      today: '2026-01-01',
    });
    await writeFile(path.join(root, 'articles/new-disease.md'), article);

    const { articles, problems } = await scanArticles(root, ['articles']);
    expect(problems.map(({ message }) => message)).toEqual([
      expect.stringMatching(/^還有 \d+ 處【待填寫】沒有完成$/),
    ]);
    expect(articles[0]?.data).toMatchObject({
      englishTitle: 'New Disease: Type A',
      reviewStatus: 'pending_review',
      published: false,
    });
  } finally {
    await rm(root, { recursive: true });
  }
});

describe('修改設定區欄位', () => {
  const source = '---\nversion: 1.0.0\nreviewStatus: approved # 註解\n---\n\nversion: 內文不會被改\n';

  test('只改指定的欄位', () => {
    expect(setFields(source, { version: '1.1.0' })).toBe(source.replace('1.0.0', '1.1.0'));
  });

  test('找不到欄位時停止，不會默默略過', () => {
    expect(() => setFields(source, { published: 'false' })).toThrow('published');
  });
});
