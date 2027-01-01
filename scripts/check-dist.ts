/**
 * 檢查建置完成的網站檔案。這是發布前的最後一道關卡，直接檢查「實際會公開的內容」。
 *
 * 用法：npm run check:dist（先執行 npm run build）
 *
 * 1. 已核准的文章都在，未核准的文章完全不在（頁面、搜尋、Sitemap、RSS、QR code）。
 * 2. 首頁的症狀入口與症狀頁，只連到已核准的文章。
 * 3. 站內連結、錨點與 base path 都正確。
 * 4. 每張 QR code 都能掃描，而且直接指向該篇文章。
 * 5. 一頁單張沒有遺漏任何一項就醫警訊。
 * 6. 每篇文章的插圖和原稿相同，一張不多、一張不少。
 * 7. 閱讀筆記只出現在自己的頁面、首頁與 Sitemap；沒有公開的筆記時，完全沒有這個區塊。
 * 8. 沒有載入任何第三方資源。
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { visit } from 'unist-util-visit';
import { DANGER_SECTION_ID } from '../src/config/article-sections.ts';
import {
  contentModes,
  resolveContentMode,
  REVIEW_WATERMARK,
  type ContentMode,
} from '../src/config/content-mode.ts';
import { resolveDeployment } from '../src/config/deployment.ts';
import { site } from '../src/config/site.ts';
import { extractPassages, listSections } from '../src/lib/articles/body-rules.ts';
import {
  scanArticles,
  scanNotes,
  type Scanned,
  type ScannedArticle,
  type ScannedNote,
} from '../src/lib/articles/scan.ts';
import { isPublishable, type Article } from '../src/lib/articles/schema.ts';
import { groupBySymptom } from '../src/lib/articles/symptoms.ts';
import { splitCitations } from '../src/lib/markdown/citations.ts';
import { findFigures } from '../src/lib/markdown/figures.ts';
import { parseMarkdown } from '../src/lib/markdown/parse.ts';
import type { Note } from '../src/lib/notes/schema.ts';
import type { SearchDocument } from '../src/lib/search.ts';
import { root } from './lib/git.ts';
import { report } from './lib/report.ts';

const staticPages = ['', 'articles/', 'about/', 'disclaimer/', 'privacy/'];
/** 供醫護人員列印的頁面，不讓搜尋引擎收錄，也不放進 Sitemap */
const printPages = ['qr-sheet/'];
const handoutPage = /^(articles\/[^/]+\/)handout\/index\.html$/;
const requiredFiles = [
  '404.html',
  'apple-touch-icon.png',
  'favicon.svg',
  'og-image.png',
  'robots.txt',
  'rss.xml',
  'search-index.json',
  'sitemap.xml',
];
const textFile = /\.(?:html|css|js|json|xml|txt|svg)$/;

interface Output {
  files: Set<string>;
  text: Map<string, string>;
  directory: string;
}

export async function findDistProblems(
  mode: ContentMode,
  directory = path.join(root, contentModes[mode].outDir),
): Promise<string[]> {
  const { site: origin, base } = resolveDeployment();
  const home = origin + (base === '/' ? '/' : `${base}/`);

  const modes = Object.values(contentModes);
  const [{ articles: allArticles }, { articles: allNotes }] = await Promise.all([
    scanArticles(root, [...new Set(modes.flatMap(({ sources }) => [...sources]))]),
    scanNotes(root, [...new Set(modes.flatMap(({ notes }) => [...notes]))]),
  ]);
  const folders: readonly string[] = [...contentModes[mode].sources, ...contentModes[mode].notes];
  const isPublished = ({ file, data }: Scanned<Article | Note>) =>
    folders.includes(path.posix.dirname(file)) && isPublishable(data);
  const published = allArticles.filter(isPublished);
  const notes = allNotes.filter(isPublished);
  const hidden = [...allArticles, ...allNotes].filter((entry) => !isPublished(entry));

  const output = await readOutput(directory);
  if (output.files.size === 0) return [`找不到建置結果：${directory}，請先執行建置`];

  return [
    ...checkFiles(output, published, notes),
    ...checkLeaks(output, published, notes, hidden),
    ...[...output.text]
      .filter(([file]) => file.endsWith('.html'))
      .flatMap(([file, html]) => checkPage(output, file, html, home, mode)),
    ...checkLists(output, published, notes, home, base),
    ...checkPrintPages(output, published),
    ...(await checkQrCodes(output, published, home)),
  ];
}

async function readOutput(directory: string): Promise<Output> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(() => []);
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'),
    );
  const text = new Map<string, string>();
  for (const file of files.filter((name) => textFile.test(name))) {
    text.set(file, await readFile(path.join(directory, file), 'utf8'));
  }
  return { files: new Set(files), text, directory };
}

/** 有兩篇以上文章的症狀才有自己的頁面 */
function symptomPages(published: ScannedArticle[]): string[] {
  return groupBySymptom(published)
    .filter(({ hasPage }) => hasPage)
    .map(({ route }) => route.slice(1));
}

/** 閱讀筆記的列表與單篇；沒有公開的筆記時，連列表也不存在 */
function notePages(notes: ScannedNote[]): string[] {
  return notes.length > 0 ? ['notes/', ...notes.map(({ data }) => `notes/${data.slug}/`)] : [];
}

/** 該有的檔案都有，文章與 QR code 的數量剛好相符 */
function checkFiles(
  { files }: Output,
  published: ScannedArticle[],
  notes: ScannedNote[],
): string[] {
  const expected = new Set([
    ...requiredFiles,
    ...[...staticPages, ...printPages].map((page) => `${page}index.html`),
    ...[...symptomPages(published), ...notePages(notes)].map((page) => `${page}index.html`),
    ...notes.flatMap(({ data }) => data.aliases.map((slug) => `notes/${slug}/index.html`)),
    ...published.flatMap(({ data }) => [
      `qr/${data.slug}.png`,
      `articles/${data.slug}/handout/index.html`,
      ...[data.slug, ...data.aliases].map((slug) => `articles/${slug}/index.html`),
    ]),
  ]);
  const missing = [...expected].filter((file) => !files.has(file));
  const unexpected = [...files].filter(
    (file) => !expected.has(file) && !/^_astro\/[\w.-]+\.(?:css|js)$/.test(file),
  );
  return [
    ...missing.map((file) => `缺少檔案：${file}`),
    ...unexpected.map((file) => `出現不應該公開的檔案：${file}`),
  ];
}

/** 未核准文章的網址與句子，不可以出現在任何檔案 */
function checkLeaks(
  { text }: Output,
  published: ScannedArticle[],
  notes: ScannedNote[],
  hidden: Scanned<Article | Note>[],
): string[] {
  const allowed = new Set([...published, ...notes].flatMap(sentences));
  const allowedAddresses = new Set([...published, ...notes].flatMap(addressesOf));
  const problems: string[] = [];

  for (const [file, content] of text) {
    for (const mark of [REVIEW_WATERMARK, '【待審稿】', '【待填寫']) {
      if (content.includes(mark)) problems.push(`${file} 含有審稿專用文字「${mark}」`);
    }
    for (const article of hidden) {
      const leaked =
        addressesOf(article).some(
          (address) => !allowedAddresses.has(address) && content.includes(address),
        ) ||
        sentences(article).some((sentence) => !allowed.has(sentence) && content.includes(sentence));
      if (leaked) problems.push(`${file} 含有未核准文章的內容：${article.file}`);
    }
  }
  return problems;
}

/** 包含舊網址。一定要加上資料夾，因為文章、筆記與症狀頁的代號可能相同 */
function addressesOf({ data }: Scanned<Article | Note>): string[] {
  const folder = 'book' in data ? 'notes' : 'articles';
  return [data.slug, ...data.aliases].map((slug) => `${folder}/${slug}/`);
}

/** 文章中足以辨識出處的句子（12 個字以上），包含插圖的替代文字與圖說 */
function sentences({ data, body }: Scanned<Article | Note>): string[] {
  const tree = parseMarkdown(body);
  const found = [data.summary, ...('book' in data ? [data.title] : [data.scopeNote, ...data.keyPoints])];
  visit(tree, 'image', ({ alt, title }) => void found.push(alt ?? '', title ?? ''));
  visit(tree, 'text', (node) => {
    for (const part of splitCitations(node.value)) {
      // 時間軸會把開頭的冒號和後面的文字分開，先去除才比對得到
      if (part.type === 'text') found.push(part.value.replace(/^\s*[：:，,]/, '').trim());
    }
  });
  return found.filter((sentence) => sentence.length >= 12).map(escapeHtml);
}

function checkPage(
  output: Output,
  file: string,
  html: string,
  home: string,
  mode: ContentMode,
): string[] {
  const problems: string[] = [];
  const fail = (message: string) => problems.push(`${file}：${message}`);
  const isRedirect = html.includes('http-equiv="refresh"');
  const route = file === '404.html' ? file : file.replace(/index\.html$/, '');

  if (!html.includes(`<html lang="${site.language}"`)) fail('缺少語言設定');
  if (!/<title>[^<]+<\/title>/.test(html)) fail('缺少標題');

  if (!isRedirect) {
    if (html.match(/<h1[\s>]/g)?.length !== 1) fail('必須剛好有一個 h1');
    for (const name of ['description', 'author']) {
      if (!new RegExp(`<meta name="${name}" content="[^"]+"`).test(html)) fail(`缺少 ${name}`);
    }
    for (const name of ['og:title', 'og:description', 'og:url', 'og:image']) {
      if (!html.includes(`<meta property="${name}" content="`)) fail(`缺少 ${name}`);
    }
    if (!html.includes('http-equiv="content-security-policy"')) fail('缺少內容安全政策（CSP）');
    // 一頁單張的標準網址是完整文章，不是自己
    const original = handoutPage.exec(file)?.[1];
    const canonical = `<link rel="canonical" href="${home}${original ?? route}">`;
    const isPrintPage = original !== undefined || printPages.includes(route);
    const shouldIndex = mode === 'production' && file !== '404.html' && !isPrintPage;
    const hasCanonical = shouldIndex || (mode === 'production' && original !== undefined);
    if (hasCanonical && !html.includes(canonical)) fail('canonical 網址不正確');
    if (!shouldIndex && !html.includes('<meta name="robots" content="noindex">')) {
      fail('這一頁不應該被搜尋引擎收錄');
    }
  }

  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
    try {
      JSON.parse(json ?? '');
    } catch {
      fail('結構化資料不是有效的 JSON');
    }
  }

  if (/<(?:iframe|embed|object|video|audio)[\s>]/.test(html)) fail('不可嵌入外部內容');
  if (/<form[^>]*\saction=/.test(html)) fail('表單不可以送出資料');

  for (const [, tag, attributes] of html.matchAll(/<([a-z][a-z0-9-]*)(\s[^>]*)>/g)) {
    for (const [, , value] of (attributes ?? '').matchAll(/\s(href|src)="([^"]*)"/g)) {
      const problem = checkLink(output, file, tag!, unescapeHtml(value ?? ''), home);
      if (problem) fail(problem);
    }
  }
  return problems;
}

function checkLink(
  { files, text }: Output,
  file: string,
  tag: string,
  link: string,
  home: string,
): string | null {
  const url = new URL(link, home + file.replace(/index\.html$/, ''));
  if (url.origin !== new URL(home).origin) {
    if (url.protocol !== 'https:') return `不允許的連結：${link}`;
    return tag === 'a' ? null : `載入了第三方資源：${link}`;
  }
  if (!url.href.startsWith(home)) return `連結沒有包含網站路徑（base path）：${link}`;

  const target = decodeURIComponent(url.pathname.slice(new URL(home).pathname.length));
  const page = target === '' || target.endsWith('/') ? `${target}index.html` : target;
  if (!files.has(page)) {
    return files.has(`${target}/index.html`) ? `連結結尾少了斜線：${link}` : `連結無法開啟：${link}`;
  }
  const anchor = decodeURIComponent(url.hash.slice(1));
  if (anchor && !text.get(page)?.includes(` id="${anchor}"`)) return `找不到錨點：${link}`;
  return null;
}

/**
 * Sitemap、RSS、搜尋索引、症狀入口與文章頁都只包含已核准的文章，一篇不多、一篇不少。
 * 閱讀筆記只出現在 Sitemap、筆記列表與首頁，不會混進疾病的搜尋與 RSS。
 */
function checkLists(
  output: Output,
  published: ScannedArticle[],
  notes: ScannedNote[],
  home: string,
  base: string,
): string[] {
  const { text } = output;
  const problems: string[] = [];
  const prefix = base === '/' ? '' : base;
  const routes = published.map(({ data }) => `articles/${data.slug}/`);
  const compare = (name: string, actual: string[], expected: string[]) => {
    const difference = [
      ...expected.filter((url) => !actual.includes(url)).map((url) => `缺少 ${url}`),
      ...actual.filter((url) => !expected.includes(url)).map((url) => `多出 ${url}`),
    ];
    if (difference.length > 0) problems.push(`${name}：${difference.join('、')}`);
  };
  const tags = (file: string, tag: string) =>
    [...(text.get(file) ?? '').matchAll(new RegExp(`<${tag}>([^<]+)</${tag}>`, 'g'))].map(
      ([, value]) => value!,
    );

  compare(
    'sitemap.xml',
    tags('sitemap.xml', 'loc'),
    [...staticPages, ...symptomPages(published), ...routes, ...notePages(notes)].map((route) => home + route),
  );
  compare('rss.xml', tags('rss.xml', 'link'), ['', ...routes].map((route) => home + route));

  const index: SearchDocument[] = JSON.parse(text.get('search-index.json') ?? '[]');
  compare('search-index.json', index.map(({ url }) => url), routes.map((r) => `${prefix}/${r}`));

  // 同時比對文字與連結：未公開文章的症狀不可以出現，也不可以連到別篇文章
  const links = (file: string, pattern: RegExp) =>
    [...(text.get(file) ?? '').matchAll(pattern)].map(([, href, label = '']) => `${label.trim()} ${href}`.trim());
  const cardLinks = (file: string) => links(file, /<h[23] class="card__title">\s*<a href="([^"]*)"/g);
  const groups = groupBySymptom(published);
  compare(
    'index.html 的症狀入口',
    links('index.html', /<a class="symptom" href="([^"]*)"[^>]*>([^<]*)</g),
    groups.map(({ symptom, route }) => `${symptom.label} ${prefix}${route}`),
  );
  for (const { route, articles, hasPage } of groups) {
    if (!hasPage) continue;
    const file = `${route.slice(1)}index.html`;
    compare(
      file,
      cardLinks(file),
      articles.map(({ data }) => `${prefix}/articles/${data.slug}/`),
    );
  }

  const noteLinks = notes.map(({ data }) => `${prefix}/notes/${data.slug}/`);
  if (notes.length > 0) compare('notes/index.html', cardLinks('notes/index.html'), noteLinks);

  const resultLinks = index.flatMap(({ questions, passages }) =>
    [...questions, ...passages].map(({ url }) => url),
  );
  for (const link of new Set(resultLinks)) {
    const problem = checkLink(output, 'search-index.json', 'a', link, home);
    if (problem) problems.push(`search-index.json：${problem}`);
  }

  for (const { data, body } of published) {
    const html = text.get(`articles/${data.slug}/index.html`) ?? '';
    compare(
      `${data.slug} 的插圖`,
      [...html.matchAll(/<figure\b[^>]*\sdata-figure="([^"]+)"/g)].map(([, id]) => id!),
      findFigures(parseMarkdown(body)).map(({ id }) => id),
    );
    const missing = listSections(body).filter(({ id }) => !html.includes(` id="${id}"`));
    if (missing.length > 0) {
      problems.push(`${data.slug} 缺少段落：${missing.map(({ heading }) => heading).join('、')}`);
    }
  }
  return problems;
}

/** 一頁單張必須包含文章的每一項就醫警訊；QR code 總覽必須列出每一篇文章 */
function checkPrintPages({ text }: Output, published: ScannedArticle[]): string[] {
  const sheet = text.get('qr-sheet/index.html') ?? '';
  return published.flatMap(({ data, body }) => {
    const { slug, title } = data;
    const handout = visibleText(text.get(`articles/${slug}/handout/index.html`) ?? '');
    const missing = extractPassages(body)
      .filter(({ id, text }) => id === DANGER_SECTION_ID && !handout.includes(visibleText(escapeHtml(text))))
      .map(({ text }) => `${slug} 的一頁單張缺少就醫警訊：${text}`);
    return sheet.includes(`「${escapeHtml(title)}」文章的 QR code`)
      ? missing
      : [...missing, `QR code 總覽缺少文章：${slug}`];
  });
}

/** 去除標籤與空白，只比較文字 */
function visibleText(html: string): string {
  return html.replace(/<[^>]+>|\s+/g, '');
}

async function checkQrCodes(
  { directory, files }: Output,
  published: ScannedArticle[],
  home: string,
): Promise<string[]> {
  const problems: string[] = [];
  for (const { data } of published) {
    const file = `qr/${data.slug}.png`;
    if (!files.has(file)) continue; // 已在 checkFiles 回報
    const image = PNG.sync.read(await readFile(path.join(directory, file)));
    const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
    const expected = `${home}articles/${data.slug}/`;
    if (decoded !== expected) {
      problems.push(`${file} 掃描結果是「${decoded ?? '無法辨識'}」，應為 ${expected}`);
    }
  }
  return problems;
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function unescapeHtml(value: string): string {
  return value
    .replaceAll('&#38;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#34;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

if (import.meta.main) {
  const mode = resolveContentMode();
  report('建置結果檢查', await findDistProblems(mode), `${contentModes[mode].outDir} 全部通過`);
}
