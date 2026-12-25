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
  questions: { url: string; question: string }[];
}

export interface SearchResult {
  document: SearchDocument;
  score: number;
  question?: { url: string; question: string };
}

/** 統一全形半形、大小寫與臺／台，並去除空白與標點 */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('臺', '台')
    .replace(/[\s\p{P}\p{S}]+/gu, '');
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

  return documents
    .map((document) => match(document, words))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score);
}

function match(document: SearchDocument, words: string[]): SearchResult {
  const scores = words.map((word) => scoreWord(document, word));
  const score = scores.includes(0) ? 0 : Math.max(...scores);
  const question = document.questions.find(({ question: text }) =>
    words.every((word) => normalize(text).includes(word)),
  );
  return { document, score, ...(question && { question }) };
}

function scoreWord(document: SearchDocument, word: string): number {
  const names = [document.title, document.englishTitle].map(normalize);
  const terms = document.terms.map(normalize);

  if (names.includes(word)) return 100;
  if (terms.includes(word)) return 90;
  if (names.some((name) => name.includes(word))) return 80;
  if (terms.some((term) => term.includes(word))) return 70;

  const contained = [...names, ...terms].filter(
    (term) => term.length >= 2 && word.includes(term),
  );
  if (contained.length > 0) {
    return 50 + Math.min(10, Math.max(...contained.map((term) => term.length)));
  }

  if (document.questions.some(({ question }) => normalize(question).includes(word))) return 40;
  if (normalize(document.summary + document.category).includes(word)) return 30;
  return 0;
}
