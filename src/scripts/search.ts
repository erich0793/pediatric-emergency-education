import { formatShortDate } from '../lib/format.ts';
import { search, type SearchDocument, type SearchResult } from '../lib/search.ts';

/**
 * 站內搜尋。
 *
 * 索引檔下載後，比對全部在瀏覽器內完成。搜尋字詞只放在網址的 # 之後，
 * 瀏覽器不會把 # 之後的內容傳給伺服器。
 */
const root = document.querySelector<HTMLElement>('[data-search]');
if (root) setUpSearch(root);

function setUpSearch(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('[data-search-form]')!;
  const input = root.querySelector<HTMLInputElement>('[data-search-input]')!;
  const status = root.querySelector<HTMLElement>('[data-search-status]')!;
  const results = root.querySelector<HTMLElement>('[data-search-results]')!;
  const hidden = root.dataset.hide ? document.getElementById(root.dataset.hide) : null;

  let index: Promise<SearchDocument[]> | undefined;
  const loadIndex = () => {
    index ??= fetch(root.dataset.index!)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<SearchDocument[]>;
      })
      .catch((error: unknown) => {
        index = undefined; // 下次輸入時重新嘗試
        throw error;
      });
    return index;
  };

  const update = async () => {
    const query = input.value.trim();
    rememberQuery(query);
    if (hidden) hidden.hidden = query !== '';
    if (query === '') {
      status.textContent = '';
      results.replaceChildren();
      return;
    }

    try {
      const documents = await loadIndex();
      if (input.value.trim() !== query) return; // 等待期間又輸入了新的字
      const matches = search(documents, query);
      status.textContent = describe(query, matches.length, documents.length);
      results.replaceChildren(...matches.map(renderResult));
    } catch {
      status.textContent = '搜尋暫時無法使用，請檢查網路後再試一次，或直接瀏覽疾病列表。';
      results.replaceChildren();
      if (hidden) hidden.hidden = false;
    }
  };

  // 注音、拼音選字完成前不搜尋，避免結果一直跳動
  input.addEventListener('input', (event) => {
    if (!(event as InputEvent).isComposing) void update();
  });
  input.addEventListener('compositionend', () => void update());
  input.addEventListener('focus', () => void loadIndex().catch(() => undefined), { once: true });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void update();
  });

  const savedQuery = readQuery();
  if (savedQuery) {
    input.value = savedQuery;
    void update();
  }
}

function describe(query: string, matches: number, total: number): string {
  if (total === 0) return '目前還沒有公開的文章，第一批文章正在由醫師審閱中。';
  if (matches === 0) {
    return `找不到「${query}」的相關文章，可以換個說法試試。若您擔心孩子的狀況，請直接就醫。`;
  }
  return `找到 ${matches} 篇文章`;
}

function renderResult({ document: article, reason }: SearchResult): HTMLElement {
  const card = element('article', 'card');

  const title = element('h3', 'card__title');
  const link = element('a', undefined, article.title);
  link.href = article.url;
  title.append(link);

  const english = element('p', 'card__english', article.englishTitle);
  english.lang = 'en';

  card.append(title, english, element('p', undefined, article.summary));

  if (reason) {
    const line = element(
      reason.url ? 'a' : 'p',
      'search__reason',
      `${reason.label}：${reason.text}`,
    );
    if (reason.url) line.setAttribute('href', reason.url);
    card.append(line);
  }

  card.append(
    element(
      'p',
      'card__meta',
      `${article.category}・最後更新 ${formatShortDate(article.updatedAt)}`,
    ),
  );
  return card;
}

function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** 記住搜尋字詞，讓使用者看完文章按「上一頁」時仍保留結果 */
function rememberQuery(query: string) {
  const { pathname, search: queryString, hash } = window.location;
  if (query) {
    history.replaceState(null, '', `#q=${encodeURIComponent(query)}`);
  } else if (hash.startsWith('#q=')) {
    history.replaceState(null, '', pathname + queryString);
  }
}

function readQuery(): string {
  const { hash } = window.location;
  if (!hash.startsWith('#q=')) return '';
  try {
    return decodeURIComponent(hash.slice(3)).trim();
  } catch {
    return '';
  }
}
