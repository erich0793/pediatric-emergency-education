import { describe, expect, test } from 'vitest';
import { scanArticles } from '../../src/lib/articles/scan.ts';
import { normalize, search, type SearchDocument } from '../../src/lib/search.ts';

const document = (
  title: string,
  englishTitle: string,
  terms: string[],
  details: Partial<SearchDocument> = {},
): SearchDocument => ({
  url: `/articles/${englishTitle.toLowerCase()}/`,
  title,
  englishTitle,
  summary: `${title}的說明`,
  category: '測試分類',
  updatedAt: '2026-01-01',
  terms,
  questions: [],
  passages: [],
  ...details,
});

const documents = [
  document('發燒', 'Fever', ['體溫升高', '退燒', '39度'], {
    questions: [{ url: '#faq-1', question: '發燒會燒壞腦子嗎？', answer: '測試回答一。' }],
    passages: [{ url: '#when-to-seek-care', label: '就醫警訊', text: '測試警訊，體溫達到 39°C' }],
  }),
  document('哮吼', 'Croup', ['狗吠聲', '喘鳴聲'], {
    questions: [{ url: '#faq-1', question: '測試問題？', answer: '測試回答二。' }],
    passages: [
      { url: '#when-to-seek-care', label: '就醫警訊', text: '測試警訊，不提拉肚子' },
      { url: '#what-is-it', label: '內文提到', text: '測試內文。' },
    ],
  }),
  document('急性細支氣管炎', 'Bronchiolitis', ['RSV', '呼吸道融合病毒']),
  document('急性腸胃炎', 'Gastroenteritis', ['嘔吐', '拉肚子']),
  document('熱性痙攣', 'Febrile Seizure', ['抽筋', '抽搐', '發燒抽搐']),
];
const titles = (query: string) => search(documents, query).map((result) => result.document.title);
const reason = (query: string) => search(documents, query)[0]?.reason;

describe('搜尋', () => {
  test.each([
    ['哮吼', '哮吼'],
    ['狗吠聲', '哮吼'],
    ['RSV', '急性細支氣管炎'],
    ['rsv', '急性細支氣管炎'],
    ['ＲＳＶ', '急性細支氣管炎'],
    ['抽筋', '熱性痙攣'],
    ['croup', '哮吼'],
    ['Febrile seizure', '熱性痙攣'],
    ['腸胃炎', '急性腸胃炎'],
    ['拉肚子', '急性腸胃炎'],
    ['小孩一直拉肚子怎麼辦', '急性腸胃炎'],
    ['會燒壞腦子', '發燒'],
    ['燒到三十九度半', '發燒'],
    ['39.5℃', '發燒'],
  ])('%s → %s', (query, expected) => {
    expect(titles(query)[0]).toBe(expected);
  });

  test('病名完全相符時排在最前面', () => {
    expect(titles('發燒')).toEqual(['發燒', '熱性痙攣']);
  });

  test('輸入多個詞時，每個詞都要符合', () => {
    expect(titles('發燒 抽搐')).toEqual(['熱性痙攣']);
    expect(titles('哮吼 腹瀉')).toEqual([]);
  });

  test('沒有結果或只有標點時回傳空清單', () => {
    expect(titles('骨折')).toEqual([]);
    expect(titles(' ，。？ ')).toEqual([]);
  });

  test('只在內文提到的文章，沒有更相關的結果時才列出', () => {
    expect(titles('測試警訊')).toEqual(['發燒', '哮吼']);
    expect(titles('拉肚子')).toEqual(['急性腸胃炎']);
  });

  test('詢問要不要就醫時，列出每篇文章的就醫警訊；同時提到病名時只列出該疾病', () => {
    expect(titles('要不要去急診')).toEqual(documents.map(({ title }) => title));
    expect(reason('要不要去急診')).toEqual({
      label: '就醫警訊',
      text: '哪些情況需要立即就醫？',
      url: '/articles/fever/#when-to-seek-care',
    });
    expect(titles('哮吼要去急診嗎')).toEqual(['哮吼']);
  });

  test.each([
    ['病名已經看得出來時，不需要說明', '小孩發燒怎麼辦', undefined],
    ['符合常見問題的標題', '燒壞', { label: '常見問題', text: '發燒會燒壞腦子嗎？', url: '#faq-1' }],
    ['符合常見問題的回答', '測試回答二', { label: '常見問題', text: '測試問題？', url: '#faq-1' }],
    [
      '符合就醫警訊',
      '三十九度',
      { label: '就醫警訊', text: '測試警訊，體溫達到 39°C', url: '#when-to-seek-care' },
    ],
    ['符合內文', '測試內文', { label: '內文提到', text: '測試內文。', url: '#what-is-it' }],
    ['符合同義詞', '一直抽筋', { label: '相關說法', text: '抽筋' }],
  ])('說明找到的原因：%s', (_, query, expected) => {
    expect(reason(query)).toEqual(expected);
  });

  test.each([
    ['臺灣 ＲＳＶ！', '台灣rsv'],
    ['三十九度', '39度'],
    ['38.5 ℃', '38度'],
    ['38度C', '38度'],
    ['十個月', '10個月'],
    ['兩歲半', '2歲半'],
    ['半歲', '6個月'],
    ['二十四小時', '24小時'],
    ['一直哭，十分不安', '一直哭十分不安'],
  ])('統一寫法：%s → %s', (text, expected) => {
    expect(normalize(text)).toBe(expected);
  });
});

describe('文章的搜尋詞', async () => {
  const root = new URL('../..', import.meta.url).pathname;
  const { articles } = await scanArticles(root, ['src/content/articles', 'private/articles']);
  const required: Record<string, string[]> = {
    fever: ['發燒', 'fever'],
    'acute-gastroenteritis': ['腸胃炎', '嘔吐', '腹瀉', '拉肚子'],
    croup: ['哮吼', 'croup', '狗吠聲'],
    bronchiolitis: ['細支氣管炎', 'RSV'],
    'febrile-seizure': ['熱性痙攣', '抽筋', '抽搐'],
  };
  const available = articles.filter(({ data }) => required[data.slug]);

  test.skipIf(available.length === 0)('指定的說法都能找到對應的文章', () => {
    const index = available.map(({ data }) => ({
      ...document(data.title, data.englishTitle, [...data.tags, ...data.searchTerms]),
      url: data.slug,
      summary: data.summary,
    }));
    const missing = available.flatMap(({ data }) =>
      required[data.slug]!.filter((query) => search(index, query)[0]?.document.url !== data.slug),
    );
    expect(missing).toEqual([]);
  });
});
