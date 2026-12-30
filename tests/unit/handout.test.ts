import { describe, expect, test } from 'vitest';
import { extractHandoutBlocks, findHandoutProblems } from '../../src/lib/articles/handout.ts';
import { validBody } from '../support/article.ts';

const withDanger = (danger: string) =>
  validBody.replace(/(?<=## 哪些情況需要立即就醫？\n\n)[\s\S]*$/, danger);
const extract = (danger: string) => extractHandoutBlocks(withDanger(danger));
const callout = (lead: string, type = 'CAUTION') =>
  `> [!${type}]\n> **${lead}**\n>\n> - 測試項目一 [@ref-one]\n> - 測試項目二\n`;

describe('用引導句判斷就醫等級', () => {
  test.each([
    ['出現任何一項，請撥打 119：', 'call-119', '請撥打 119', '出現任何一項'],
    ['出現以下任何一項，請撥打119：', 'call-119', '請撥打119', '出現以下任何一項'],
    ['出現任何一項，請立即前往急診：', 'emergency', '請立即前往急診', '出現任何一項'],
    ['出現任何一項，請撥打 119 或立即前往急診：', 'call-119', '請撥打 119 或立即前往急診', '出現任何一項'],
    ['沒有上面的警訊，但出現以下情況，請當天就醫：', 'same-day', '請當天就醫', '沒有上面的警訊，但出現以下情況'],
    [
      '沒有上面的警訊，但出現以下情況，請當天就醫；診所休診時，請前往急診：',
      'same-day',
      '請當天就醫；診所休診時，請前往急診',
      '沒有上面的警訊，但出現以下情況',
    ],
  ])('%s', (lead, level, label, condition) => {
    expect(extract(callout(lead))).toEqual([
      { level, label, condition, html: '<ul><li>測試項目一</li><li>測試項目二</li></ul>' },
    ]);
  });

  test.each([
    '測試年齡的孩子，出現任何一項，請立即前往急診：',
    '出現任何一項，而且符合測試條件，請撥打 119：',
    '出現任何一項，請撥打 119，並等待測試：',
    '出現任何一項，請先詢問：',
    '請撥打 119：',
  ])('有其他條件或認不出等級時不猜測，完整保留原句：%s', (lead) => {
    const [block, ...others] = extract(callout(lead));
    expect(others).toEqual([]);
    expect(block).toMatchObject({ level: null, label: '危險警訊', condition: null });
    expect(block!.html).toContain(`<p><strong>${lead}</strong></p><ul>`);
  });
});

describe('內容完整', () => {
  test('依原順序保留每一塊，包含提醒區塊以外的文字', () => {
    const blocks = extract(
      `開頭說明。 [@ref-one]\n\n${callout('出現任何一項，請撥打 119：')}\n` +
        `${callout('照顧時請避免：', 'WARNING')}\n### 小標題\n\n結尾說明。\n`,
    );
    expect(blocks.map(({ level, label }) => [level, label])).toEqual([
      [null, null],
      ['call-119', '請撥打 119'],
      [null, '提醒'],
      [null, null],
    ]);
    expect(blocks[0]!.html).toBe('<p>開頭說明。</p>');
    expect(blocks[3]!.html).toBe('<h3>小標題</h3><p>結尾說明。</p>');
  });

  test('同一個區塊的第二份清單，不會誤用第一份的等級', () => {
    const blocks = extract(
      '> [!CAUTION]\n> 出現任何一項，請撥打 119：\n>\n> - 項目一 [@ref-one]\n>\n' +
        '> 等待時的說明。\n>\n> 其他測試情況：\n>\n> - 項目二\n',
    );
    expect(blocks).toEqual([
      {
        level: 'call-119',
        label: '請撥打 119',
        condition: '出現任何一項',
        html: '<ul><li>項目一</li></ul><p>等待時的說明。</p>',
      },
      { level: null, label: '危險警訊', condition: null, html: '<p>其他測試情況：</p><ul><li>項目二</li></ul>' },
    ]);
  });

  test('去除引用編號，保留粗體、連結文字與多層清單，並轉換特殊符號', () => {
    const [block] = extract(
      '> [!CAUTION]\n> 前半句。 [@ref-one] 後半句 < 10 & **粗體**，請看[其他文章](https://example.com/)。\n>\n' +
        '> 1. 第一層\n>    - 第二層 [@ref-one]\n',
    );
    expect(block!.html).toBe(
      '<p>前半句。後半句 &lt; 10 &amp; <strong>粗體</strong>，請看其他文章。</p>' +
        '<ol><li>第一層<ul><li>第二層</li></ul></li></ol>',
    );
  });

  test('只讀取最後一段，不包含其他段落', () => {
    expect(JSON.stringify(extractHandoutBlocks(validBody))).not.toContain('說明文字');
  });

  test('無法印出的內容會在文章檢查時出現錯誤，不會默默略過', () => {
    expect(findHandoutProblems(validBody)).toEqual([]);
    expect(findHandoutProblems(withDanger('<b>文字</b>')).join()).toContain('無法印成一頁單張');
  });
});
