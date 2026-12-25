import { describe, expect, test } from 'vitest';
import {
  extractPassages,
  extractQuestions,
  findBodyProblems,
  toPlainText,
} from '../../src/lib/articles/body-rules.ts';
import { articleSchema } from '../../src/lib/articles/schema.ts';
import { articleData, validBody } from '../support/article.ts';

const article = articleSchema.parse(articleData());
const check = (body: string, overrides = {}) => findBodyProblems(body, { ...article, ...overrides });

test('符合模板的文章沒有問題', () => {
  expect(check(validBody)).toEqual([]);
});

describe('文章架構', () => {
  test.each([
    ['缺少段落', validBody.replace('## 疾病通常如何發展？', '說明'), '缺少大標題'],
    ['多出段落', `${validBody}\n## 其他\n\n文字`, '出現未定義的大標題'],
    ['使用一級標題', `# 標題\n\n${validBody}`, '一級標題'],
    [
      '順序錯誤',
      validBody
        .replace('## 這是什麼疾病？', '## 暫存')
        .replace('## 疾病通常如何發展？', '## 這是什麼疾病？')
        .replace('## 暫存', '## 疾病通常如何發展？'),
      '順序或數量不正確',
    ],
    ['段落沒有內容', validBody.replace('說明文字。\n\n## 疾病通常', '\n## 疾病通常'), '沒有內容'],
  ])('%s', (_, body, message) => {
    expect(check(body).join()).toContain(message);
  });
});

describe('引用', () => {
  test('引用不存在的參考資料', () => {
    expect(check(validBody.replace('[@ref-one]', '[@ref-one; @unknown]'))).toEqual([
      '內文引用了不存在的參考資料：[@unknown]',
    ]);
  });

  test('列出卻沒有引用的參考資料', () => {
    const references = [...article.references, { ...article.references[0]!, id: 'unused' }];
    expect(check(validBody, { references })).toEqual(['參考資料「unused」沒有在內文中被引用']);
  });

  test.each(['[@Ref-One]', '［@ref-one］', '[ @ref-one ]'])('格式錯誤的引用：%s', (citation) => {
    expect(check(`${validBody}\n文字 ${citation}`).join()).toContain('引用格式不正確');
  });
});

describe('醫療安全', () => {
  test('一定要有危險警訊區塊，而且警訊要有來源', () => {
    expect(check(validBody.replace('[!CAUTION]', '[!WARNING]')).join()).toContain('必須包含危險警訊');
    expect(check(validBody.replace('測試警訊 [@ref-one]', '測試警訊')).join()).toContain(
      '至少需要一筆引用',
    );
  });

  test('常見問題必須先寫結論', () => {
    expect(check(validBody.replace('**簡短結論。** 解釋。', '解釋。')).join()).toContain('簡短結論');
  });

  test.each([
    '這種情況一定不用看醫生',
    '這個疾病絕對不會有危險',
    '只要出現咳嗽就一定是哮吼',
    '不需要檢查就能確定診斷',
    '保證有效',
    '完全沒有副作用',
  ])('不接受絕對語句：%s', (sentence) => {
    expect(check(validBody.replace('說明文字。', `${sentence}。`)).join()).toContain('避免絕對語句');
    expect(check(validBody, { summary: sentence }).join()).toContain('避免絕對語句');
  });

  test('不誤判一般說明', () => {
    const sentence = '多數孩子不需要抽血；是否需要檢查，由醫師依年齡與症狀決定。';
    expect(check(validBody.replace('說明文字。', sentence))).toEqual([]);
  });
});

describe('就醫的急迫程度', () => {
  test.each(['請儘快就醫', '請盡早就醫', '請立即就醫', '請馬上看醫生', '請提早回診'])(
    '不接受沒有期限與地點的說法：%s',
    (sentence) => {
      const message = `就醫的急迫程度不明確：「${sentence.slice(1)}」`;
      expect(check(validBody.replace('說明文字。', `${sentence}。`)).join()).toContain(message);
      expect(check(validBody, { scopeNote: sentence }).join()).toContain(message);
      expect(check(validBody, { keyPoints: [sentence] }).join()).toContain(message);
    },
  );

  test('接受三種固定說法，也可以提到固定標題', () => {
    const sentence =
      '請撥打 119。請立即前往急診。請當天就醫。詳見「哪些情況需要立即就醫？」。';
    expect(check(validBody.replace('說明文字。', sentence))).toEqual([]);
  });
});

describe('Markdown 語法', () => {
  test('中文標點旁的粗體能正確轉換', () => {
    expect(check(validBody.replace('說明文字。', '**重點。**後面的文字'))).toEqual([]);
  });

  test('沒有成對的粗體符號與不支援的區塊會被擋下', () => {
    expect(check(validBody.replace('說明文字。', '**重點')).join()).toContain('粗體符號');
    expect(check(`${validBody}\n> [!TIP]\n> 文字`).join()).toContain('不支援的提醒區塊');
  });
});

describe('提供給搜尋的內容', () => {
  test('常見問題包含錨點、問題與回答', () => {
    expect(extractQuestions(validBody)).toEqual([
      { id: 'faq-1', question: '測試問題？', answer: '簡短結論。解釋。\n' },
    ]);
  });

  test('內文以句子與清單項目為單位，不包含引導句、表格與常見問題', () => {
    const body = validBody
      .replace('說明文字。 [@ref-one]', '第一句。 [@ref-one] 第二句。\n\n| 欄 |\n| --- |\n| 表格 |')
      .replace('> 測試警訊 [@ref-one]', '> **出現任何一項：**\n>\n> - 警訊一 [@ref-one]\n> - 警訊二');
    expect(extractPassages(body)).toEqual([
      { id: 'what-is-it', text: '第一句。' },
      { id: 'what-is-it', text: '第二句。' },
      { id: 'why-symptoms', text: '說明文字。' },
      { id: 'natural-course', text: '說明文字。' },
      { id: 'treatment', text: '說明文字。' },
      { id: 'when-to-seek-care', text: '警訊一' },
      { id: 'when-to-seek-care', text: '警訊二' },
    ]);
  });
});

test('純文字不包含引用標記與語法符號', () => {
  const text = toPlainText(validBody);
  expect(text).toContain('簡短結論。');
  expect(text).not.toMatch(/[@*#>]/);
});
