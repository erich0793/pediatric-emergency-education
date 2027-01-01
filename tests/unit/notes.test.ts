import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { findNoteProblems } from '../../src/lib/articles/body-rules.ts';
import { scanNotes } from '../../src/lib/articles/scan.ts';
import { noteSchema } from '../../src/lib/notes/schema.ts';
import { reference } from '../support/article.ts';

const noteData = (overrides: Record<string, unknown> = {}) => ({
  title: '測試筆記',
  slug: 'test-note',
  summary: '這是測試用的摘要。',
  book: { title: '測試書名', authors: ['測試作者'], publisher: '測試出版社', year: 2020 },
  author: 'Erich醫師',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-02',
  version: '1.0.0',
  reviewStatus: 'pending_review',
  reviewedAt: null,
  reviewer: null,
  published: false,
  ...overrides,
});
const approved = { reviewStatus: 'approved', reviewedAt: '2026-01-02', reviewer: 'Erich醫師', published: true };

function problems(data: unknown): string[] {
  const result = noteSchema.safeParse(data);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('審核與發布的規則和文章相同', () => {
  test('待審稿與已核准的筆記都能通過，不需要參考資料', () => {
    expect(problems(noteData())).toEqual([]);
    expect(problems(noteData(approved))).toEqual([]);
  });

  test.each([
    ['待審稿不可以設定為發布', { published: true }, '狀態是 pending_review，published 必須是 false'],
    ['核准之後又修改', { ...approved, updatedAt: '2026-01-03' }, '必須重新審閱'],
    ['有待查證的參考資料', { ...approved, references: [reference({ verified: false })] }, '不可核准：ref-one'],
    ['作者不是公開名稱', { author: '某個真實姓名' }, '只能使用'],
  ])('%s', (_, fields, message) => {
    expect(problems(noteData(fields)).join()).toContain(message);
  });

  test('不接受未定義的欄位，例如購書連結', () => {
    const book = { ...noteData().book, url: 'https://example.com/' };
    expect(problems(noteData({ book }))).toHaveLength(1);
    expect(problems(noteData({ hospital: '測試' }))).toHaveLength(1);
  });
});

describe('內文規則', () => {
  const check = (body: string) =>
    findNoteProblems(body, { summary: '摘要', references: [noteReference] });
  const noteReference = { ...reference(), abstractOnly: false };
  const cited = '有引用來源。 [@ref-one]';

  test('段落可以自由安排，也可以沒有大標題', () => {
    expect(check(cited)).toEqual([]);
    expect(check(`開頭的文字。\n\n## 自訂的標題\n\n> 引用的文字\n\n${cited}`)).toEqual([]);
  });

  test.each([
    ['放圖片', `${'!'}[封面](https://example.com/cover.png)\n\n${cited}`, '不可以放圖片'],
    ['放文章使用的插圖', `${'!'}[替代文字](figure:sample "圖說")\n\n${cited}`, '不可以放圖片'],
    ['使用一級標題', `# 標題\n\n${cited}`, '不可使用一級標題'],
    ['標題底下沒有內容', `## 標題\n\n## 另一個標題\n\n${cited}`, '「標題」沒有內容'],
    ['引用不存在的參考資料', `${cited} [@other]`, '不存在的參考資料：[@other]'],
    ['參考資料沒有被引用', '沒有引用。', '「ref-one」沒有在內文中被引用'],
    ['絕對語句', `孩子絕對不會有問題。${cited}`, '避免絕對語句'],
    ['沒有期限的就醫說法', `請儘早就醫。${cited}`, '急迫程度不明確'],
  ])('%s 會被擋下', (_, body, message) => {
    expect(check(body).join()).toContain(message);
  });

  test('沒有內容', () => {
    expect(findNoteProblems('', { summary: '摘要', references: [] })).toEqual(['筆記沒有內容']);
  });
});

test('模板除了「待填寫」之外沒有其他問題', async () => {
  const template = await readFile(new URL('../../templates/note-template.md', import.meta.url), 'utf8');
  const root = await mkdtemp(path.join(tmpdir(), 'note-'));
  try {
    await mkdir(path.join(root, 'notes'));
    const note = template
      .replace('【待填寫：網址代號】', 'new-note')
      .replaceAll('【待填寫：日期】', '2026-01-01')
      .replace('year: 2000 # 【待填寫', 'year: 2020 # 【待填寫');
    await writeFile(path.join(root, 'notes/new-note.md'), note);
    const { articles, problems: found } = await scanNotes(root, ['notes']);
    expect(found.map(({ message }) => message)).toEqual([
      expect.stringMatching(/^還有 \d+ 處【待填寫】沒有完成$/),
    ]);
    expect(articles[0]?.data).toMatchObject({ reviewStatus: 'pending_review', published: false });
  } finally {
    await rm(root, { recursive: true });
  }
});
