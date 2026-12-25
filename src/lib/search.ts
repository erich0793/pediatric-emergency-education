import { DANGER_SECTION_ID, writtenSections } from '../config/article-sections.ts';

/** 搜尋索引中的一篇文章。索引在建置時產生，只包含已核准且發布的文章。 */
export interface SearchDocument {
  url: string;
  title: string;
  englishTitle: string;
  summary: string;
  category: string;
  updatedAt: string;
  /** 標籤、症狀與同義詞 */
  terms: string[];
  questions: { url: string; question: string; answer: string }[];
  /** 常見問題以外的句子，就醫警訊排在最前面 */
  passages: { url: string; label: string; text: string }[];
}

export interface SearchResult {
  document: SearchDocument;
  score: number;
  /** 為什麼會找到這篇文章；從病名與摘要就看得出來時不提供 */
  reason?: SearchReason;
}

export interface SearchReason {
  label: string;
  text: string;
  url?: string;
}

/** 分數不超過這個值，代表只在內文順帶提到 */
const MENTION_SCORE = 20;

/** 詢問要不要就醫的說法。網站不做判斷，只列出每篇文章的「哪些情況需要立即就醫？」 */
const CARE_SCORE = 10;
const careWords = ['急診', '醫院', '就醫', '看醫生', '看醫師'];
const careSection = writtenSections.find(({ id }) => id === DANGER_SECTION_ID)!;

/**
 * 統一不同的寫法，並去除空白與標點：
 * 全形半形、大小寫、臺／台、℃／度，以及國字與阿拉伯數字（三十九度 → 39度）。
 */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('臺', '台')
    .replaceAll('半歲', '六個月')
    .replace(/°c?|度c(?![a-z])/g, '度')
    .replace(CHINESE_NUMBER, toDigits)
    .replace(/(?<=\d)\.\d+(?=\s*度)/g, '') // 38.5 度 → 38 度
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

/** 後面接著時間、年齡、溫度或次數的國字數字；「一直」「十分」等詞不轉換 */
const CHINESE_NUMBER =
  /[零一二三四五六七八九十兩]+(?=個(?:月|星期|禮拜|小時)|小時|分鐘|[歲週天日度次])/g;

/** 三十九 → 39，十 → 10，兩 → 2 */
function toDigits(number: string): string {
  const digit = (character: string) =>
    character === '兩' ? 2 : '零一二三四五六七八九'.indexOf(character);
  if (!number.includes('十')) return [...number].map(digit).join('');
  const [tens, ones] = number.split('十');
  return String((tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0));
}

/**
 * 搜尋文章。
 *
 * 以空白分隔的每個詞都必須符合；整句話（例如「小孩發燒怎麼辦」）
 * 則會反過來檢查句子裡是否包含病名、症狀或同義詞。
 */
export function search(documents: SearchDocument[], query: string): SearchResult[] {
  const words = query.split(/[\s,，、。;；]+/).map(normalize).filter(Boolean);
  if (words.length === 0) return [];

  const results = documents
    .map((document) => match(document, words))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);

  // 只在內文順帶提到的文章，沒有更相關的結果時才列出
  const relevant = results.filter((result) => result.score > MENTION_SCORE);
  return relevant.length > 0 ? relevant : results;
}

function match(document: SearchDocument, words: string[]): SearchResult {
  const matches = words.map((word) => ({ word, ...matchWord(document, word) }));
  if (matches.some(({ score }) => score === 0)) return { document, score: 0 };

  const score = Math.max(...matches.map((item) => item.score));
  const reason = explain(document, matches);
  return { document, score, ...(reason && { reason }) };
}

interface WordMatch {
  score: number;
  /** 文章中實際符合的說法 */
  found: string;
}

function matchWord(document: SearchDocument, word: string): WordMatch {
  const names = [document.title, document.englishTitle].map(normalize);
  const terms = document.terms.map(normalize);
  const exact = (score: number): WordMatch => ({ score, found: word });

  if (names.includes(word)) return exact(100);
  if (terms.includes(word)) return exact(90);
  if (names.some((name) => name.includes(word))) return exact(80);
  if (terms.some((term) => term.includes(word))) return exact(70);

  const [longest] = [...names, ...terms]
    .filter((term) => term.length >= 2 && word.includes(term))
    .sort((a, b) => b.length - a.length);
  if (longest) return { score: 50 + Math.min(10, longest.length), found: longest };

  if (document.questions.some(({ question }) => includes(question, word))) return exact(40);
  if (includes(document.summary + document.category, word)) return exact(30);
  if (findMention(document, word)) return exact(MENTION_SCORE);
  if (careWords.some((care) => word.includes(care))) return exact(CARE_SCORE);
  return exact(0);
}

function explain(
  document: SearchDocument,
  matches: (WordMatch & { word: string })[],
): SearchReason | undefined {
  const faq = document.questions.find(({ question }) =>
    matches.every(({ word }) => includes(question, word)),
  );
  if (faq) return { label: '常見問題', text: faq.question, url: faq.url };

  const { title, englishTitle, summary, category } = document;
  const isVisible = (text: string) => includes(title + englishTitle + summary + category, text);

  for (const { word, found, score } of matches) {
    if (isVisible(word)) continue;
    if (score === CARE_SCORE) {
      return { label: '就醫警訊', text: careSection.heading, url: `${document.url}#${careSection.id}` };
    }
    const mention = findMention(document, word);
    if (mention) return mention;
    if (isVisible(found)) continue;

    const term = document.terms.find((term) => includes(term, found));
    return findMention(document, found) ?? (term ? { label: '相關說法', text: term } : undefined);
  }
  return undefined;
}

function findMention({ passages, questions }: SearchDocument, word: string): SearchReason | undefined {
  const passage = passages.find(({ text }) => includes(text, word));
  if (passage) return passage;
  const faq = questions.find(({ question, answer }) => includes(question + answer, word));
  return faq && { label: '常見問題', text: faq.question, url: faq.url };
}

function includes(text: string, word: string): boolean {
  return normalize(text).includes(word);
}
