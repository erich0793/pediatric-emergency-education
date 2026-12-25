import { describe, expect, test } from 'vitest';
import { scanArticles } from '../../src/lib/articles/scan.ts';
import { normalize, search, type SearchDocument } from '../../src/lib/search.ts';

const document = (title: string, englishTitle: string, terms: string[], question = '') =>
  ({
    url: `/articles/${englishTitle.toLowerCase()}/`,
    title,
    englishTitle,
    summary: `${title}的說明`,
    category: '測試分類',
    updatedAt: '2026-01-01',
    terms,
    questions: question ? [{ url: '#faq-1', question }] : [],
  }) satisfies SearchDocument;

const documents = [
  document('發燒', 'Fever', ['體溫升高', '退燒'], '發燒會燒壞腦子嗎？'),
  document('哮吼', 'Croup', ['狗吠聲', '喘鳴聲']),
  document('急性細支氣管炎', 'Bronchiolitis', ['RSV', '呼吸道融合病毒']),
  document('急性腸胃炎', 'Gastroenteritis', ['嘔吐', '拉肚子']),
  document('熱性痙攣', 'Febrile Seizure', ['抽筋', '抽搐', '發燒抽搐']),
];
const titles = (query: string) => search(documents, query).map((result) => result.document.title);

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

  test('符合常見問題時一併回傳問題連結', () => {
    expect(search(documents, '燒壞')[0]?.question?.question).toBe('發燒會燒壞腦子嗎？');
  });

  test('統一全形、大小寫與臺／台', () => {
    expect(normalize('臺灣 ＲＳＶ！')).toBe('台灣rsv');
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
