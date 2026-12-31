import type { List, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { describe, expect, test } from 'vitest';
import { findBodyProblems } from '../../src/lib/articles/body-rules.ts';
import { articleSchema } from '../../src/lib/articles/schema.ts';
import { parseMarkdown } from '../../src/lib/markdown/parse.ts';
import { remarkArticle } from '../../src/lib/markdown/remark-article.ts';
import { isTimeLabel } from '../../src/lib/markdown/timeline.ts';
import { articleData, validBody } from '../support/article.ts';

const COURSE = '## 疾病通常如何發展？\n\n';
const list = '- **第 1–3 天**：說明甲 [@ref-one]\n- **接下來 1–2 週**：說明乙\n';

/** 執行與網站相同的轉換，取出所有清單 */
function transform(body: string): List[] {
  const tree: Root = parseMarkdown(body);
  const file = { data: { astro: { frontmatter: articleData() } } };
  remarkArticle()(tree, file as unknown as VFile);
  const lists: List[] = [];
  visit(tree, 'list', (node) => void lists.push(node));
  return lists;
}

const isMarked = (node: RootContent) =>
  JSON.stringify(node.data ?? {}).includes('"className":["timeline"]');

describe('病程的時間', () => {
  test.each([
    '第 1–3 天',
    '第1-3天',
    '第 1～2 天：',
    '第一週',
    '24 小時內',
    '前 48 小時',
    '3 天後',
    '數天後',
    '接下來 1–2 週',
    '約 10–14 天',
    '2–3 個月',
    '第 1 天到第 2 週',
    '發病第 3–5 天',
    '發病 24 小時內',
    '出現症狀後 2–3 天',
    '發病當天',
    '第 7–10 天（恢復期）',
  ])('是時間：%s', (label) => {
    expect(isTimeLabel(label)).toBe(true);
  });

  test.each([
    '3 歲以下',
    '未滿 3 個月',
    '3 個月大',
    '每 4 小時',
    '一天 3 次',
    '潛伏期',
    '第一次發作',
    '第 2 型',
    '持續 3 天以上',
    '多數孩子 3 天內會改善',
    '39 度',
    '',
  ])('不是時間：%s', (label) => {
    expect(isTimeLabel(label)).toBe(false);
  });
});

describe('轉換成時間軸', () => {
  test('仍然是同一份清單，文字完全不變', () => {
    const [timeline] = transform(COURSE + list);
    expect(timeline?.data).toMatchObject({ hProperties: { className: ['timeline'], role: 'list' } });
    expect(timeline?.ordered).toBe(false);
    expect(timeline?.children.map((item) => toString(item))).toEqual([
      '第 1–3 天：說明甲',
      '接下來 1–2 週：說明乙',
    ]);
  });

  test('時間與後面的冒號放在同一組', () => {
    const label = (body: string) => {
      const paragraph = transform(COURSE + body)[0]?.children[0]?.children[0];
      return paragraph?.type === 'paragraph' ? toString(paragraph.children[0]) : null;
    };
    expect(label(list)).toBe('第 1–3 天：');
    expect(label('- **第 1 天：**說明甲\n- **第 2 天：**說明乙')).toBe('第 1 天：');
    expect(label('- **第 1 天**，說明甲\n- **第 2 天**，說明乙')).toBe('第 1 天，');
    expect(label('- **第 1 天** 說明甲\n- **第 2 天** 說明乙')).toBe('第 1 天');
  });

  test.each([
    ['只有 1 項', '- **第 1 天**：說明'],
    ['有一項不是時間', '- **第 1 天**：說明\n- **發燒**：說明'],
    ['有一項沒有粗體', '- **第 1 天**：說明\n- 第 2 天：說明'],
    ['時間不在開頭', '- 大約在**第 1 天**\n- 大約在**第 2 天**'],
    ['編號清單', '1. **第 1 天**：說明\n2. **第 2 天**：說明'],
  ])('維持原樣：%s', (_, body) => {
    const lists = transform(COURSE + body);
    expect(lists).toHaveLength(1);
    expect(lists.some(isMarked)).toBe(false);
    expect(JSON.stringify(lists)).not.toContain('timeline__time');
  });

  test('其他段落的清單不會轉換', () => {
    expect(transform(`## 這是什麼疾病？\n\n${list}`).some(isMarked)).toBe(false);
  });

  test('時間軸的寫法可以通過文章檢查', () => {
    const body = validBody.replace(`${COURSE}說明文字。`, COURSE + list);
    expect(body).toContain('第 1–3 天');
    expect(findBodyProblems(body, articleSchema.parse(articleData()))).toEqual([]);
  });
});
