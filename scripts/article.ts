/**
 * 文章管理
 *
 * npm run article                    列出所有文章與狀態
 * npm run article new                建立新文章
 * npm run article revise <slug>      修改已經公開的文章
 * npm run article approve <slug>     核准文章。只有 Erich醫師本人可以決定
 *
 * 閱讀筆記改用 npm run note，revise 與 approve 的做法相同；新增時複製 templates/note-template.md。
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { categories, getCategory } from '../src/config/categories.ts';
import { site } from '../src/config/site.ts';
import { figureFile, figureIds, readFigureSource } from '../src/lib/articles/figures.ts';
import {
  formatProblems,
  scanArticles,
  scanNotes,
  type Scanned,
  type ScanResult,
} from '../src/lib/articles/scan.ts';
import { reviewStatusLabels, type Article } from '../src/lib/articles/schema.ts';
import { formatDate } from '../src/lib/format.ts';
import type { Note } from '../src/lib/notes/schema.ts';
import { compareVersions } from './check-history.ts';
import { root } from './lib/git.ts';

type Entry = Scanned<Article | Note>;

/** 文章與閱讀筆記放在不同的資料夾，修改與核准的流程相同 */
interface Shelf {
  label: string;
  drafts: string;
  online: string;
  scan: (root: string, sources: readonly string[]) => Promise<ScanResult<Article | Note>>;
}

const articleShelf: Shelf = {
  label: '文章',
  drafts: 'private/articles',
  online: 'src/content/articles',
  scan: scanArticles,
};

const noteShelf: Shelf = {
  label: '閱讀筆記',
  drafts: 'private/notes',
  online: 'src/content/notes',
  scan: scanNotes,
};

/** 可預期的操作錯誤：只顯示訊息，不顯示程式細節 */
class UsageError extends Error {}

export function approvalStatement(title: string, version: string): string {
  return `我已審閱並核准「${title}」${version}`;
}

/** 修改文章開頭設定區的單一欄位，保留其他文字與註解 */
export function setFields(source: string, fields: Record<string, string>): string {
  const [, open, header, rest] = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n[\s\S]*)$/.exec(source) ?? [];
  if (!open || header === undefined || !rest) throw new Error('找不到文章開頭的設定區');

  let updated = header;
  for (const [name, value] of Object.entries(fields)) {
    const line = new RegExp(`^${name}:[^\\r\\n]*`, 'gm');
    if (updated.match(line)?.length !== 1) throw new Error(`設定區應該剛好有一行 ${name}`);
    updated = updated.replace(line, () => `${name}: ${value}`);
  }
  return open + updated + rest;
}

export function fillTemplate(
  template: string,
  values: { title: string; englishTitle: string; slug: string; category: string; today: string },
): string {
  const { today, ...fields } = values;
  const quoted = Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [name, /[:#"'[\]{}]/.test(value) ? JSON.stringify(value) : value]),
  );
  return setFields(template, quoted).replaceAll('【待填寫：日期】', today);
}

/** 台灣時間的今天 */
function today(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
}

async function list({ label, drafts, online, scan }: Shelf) {
  const { articles, problems } = await scan(root, [online, drafts]);
  if (articles.length === 0) console.log(`目前沒有${label}。`);
  for (const { file, data } of articles) {
    const state = data.reviewStatus === 'approved' && data.published ? '公開中' : '未公開';
    console.log(`${state}｜${reviewStatusLabels[data.reviewStatus]}｜${data.title} ${data.version}｜${file}`);
  }
  // 草稿與公開版本會使用同一個網址，這是修改文章時的正常情況
  const real = problems.filter(({ message }) => !message.startsWith('網址「'));
  if (real.length > 0) console.log(`\n需要處理：\n${formatProblems(real)}`);
}

async function create({ drafts, online }: Shelf, ask: Ask) {
  const title = await ask('中文病名（例如：哮吼）：');
  const englishTitle = await ask('英文病名（例如：Croup）：');
  const suggested = englishTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const slug = (await ask(`網址代號，公開後不可更改（直接按 Enter 使用 ${suggested}）：`)) || suggested;
  if (!title || !englishTitle || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new UsageError('病名不可空白，網址代號只能使用小寫英文、數字與連字號。');
  }

  categories.forEach(({ name }, index) => console.log(`  ${index + 1}. ${name}`));
  const category = categories[Number(await ask('分類（輸入數字）：')) - 1];
  if (!category) throw new UsageError('沒有這個分類。');

  const file = `${drafts}/${slug}.md`;
  if (existsSync(path.join(root, file)) || existsSync(path.join(root, online, `${slug}.md`))) {
    throw new UsageError(`已經有網址代號是 ${slug} 的文章。`);
  }
  const template = await readFile(path.join(root, 'templates/article-template.md'), 'utf8');
  await mkdir(path.join(root, drafts), { recursive: true });
  await writeFile(
    path.join(root, file),
    fillTemplate(template, { title, englishTitle, slug, category: category.id, today: today() }),
  );
  console.log(`\n已建立 ${file}\n請把所有【待填寫】換成內容，再執行 npm run check:drafts。`);
}

async function revise({ label, drafts, online, scan }: Shelf, slug: string) {
  const { articles } = await scan(root, [online]);
  const current = articles.find(({ data }) => data.slug === slug);
  if (!current) throw new UsageError(`${online} 沒有 ${slug} 這篇${label}。`);
  const draft = `${drafts}/${path.posix.basename(current.file)}`;
  if (existsSync(path.join(root, draft))) throw new UsageError(`${draft} 已經有修改中的草稿。`);

  const [major, minor] = current.data.version.split('.').map(Number);
  const version = `${major}.${minor! + 1}.0`;
  const source = await readFile(path.join(root, current.file), 'utf8');
  const figures = await readFigures(current.file, current.body);
  for (const [id, content] of figures) {
    const existing = await readFigureSource(root, figureFile(draft, id));
    if (existing !== null && existing !== content) {
      throw new UsageError(`${figureFile(draft, id)} 已經有內容不同的插圖，請先改名或移走。`);
    }
  }
  await mkdir(path.join(root, drafts), { recursive: true });
  await writeFigures(draft, figures);
  await writeFile(
    path.join(root, draft),
    setFields(source, {
      version,
      updatedAt: today(),
      reviewStatus: 'pending_review',
      reviewedAt: 'null',
      reviewer: 'null',
      published: 'false',
    }),
  );
  console.log(`已建立修改用的草稿：${draft}（版本 ${version}）\n重新核准之前，網站會繼續顯示原本的 ${current.data.version} 版。`);
}

async function approve(shelf: Shelf, slug: string, ask: Ask) {
  const { articles, problems } = await shelf.scan(root, [shelf.drafts]);
  const draft = articles.find(({ data }) => data.slug === slug);
  const draftProblems = problems.filter(
    ({ file }) => file === `${shelf.drafts}/${slug}.md` || file === draft?.file,
  );
  if (draftProblems.length > 0) {
    throw new UsageError(`檢查沒有通過，無法核准：\n${formatProblems(draftProblems)}`);
  }
  if (!draft) throw new UsageError(`${shelf.drafts} 沒有 ${slug} 這篇${shelf.label}。`);

  const { data } = draft;
  const unverified = data.references.filter(({ verified }) => !verified);
  if (unverified.length > 0) {
    throw new UsageError(`還有待查證的參考資料，無法核准：${unverified.map(({ id }) => id).join('、')}`);
  }
  const target = `${shelf.online}/${path.posix.basename(draft.file)}`;
  const publicArticles = (await shelf.scan(root, [shelf.online])).articles;
  const online = publicArticles.find((item) => item.data.slug === slug);
  if (online && compareVersions(data.version, online.data.version) <= 0) {
    throw new UsageError(`版本必須大於公開中的 ${online.data.version}，目前是 ${data.version}。`);
  }

  const others = publicArticles.filter((item) => item !== online);
  const figures = await readFigures(draft.file, draft.body);
  for (const [id, content] of figures) {
    const owner = findFigureOwner(others, id);
    if (owner && (await readFigureSource(root, figureFile(target, id))) !== content) {
      throw new UsageError(
        `插圖 ${id} 也用在已公開的「${owner.data.title}」，但內容不同。請換一個代號，才不會改到已經核准的文章。`,
      );
    }
  }

  const statement = approvalStatement(data.title, data.version);
  const abstracts = data.references.filter(({ abstractOnly }) => abstractOnly).length;
  console.log(`
${describe(data)}
版本：${data.version}，更新日期 ${formatDate(data.updatedAt)}
參考資料：${data.references.length} 筆，其中 ${abstracts} 筆只核對過論文摘要
插圖：${figures.size === 0 ? '無' : `${figures.size} 張（${[...figures.keys()].join('、')}）`}

核准代表 ${site.author}本人已經逐字審閱內容、警訊、插圖與參考資料。
檢查表請見 MEDICAL_REVIEW.md。這個決定不能由 AI 工具代替。

請輸入下面這句話完成核准，輸入其他內容會取消：
${statement}`);
  if ((await ask('> ')) !== statement) throw new UsageError('文字不相符，沒有核准，檔案維持原狀。');

  const approved = setFields(await readFile(path.join(root, draft.file), 'utf8'), {
    reviewStatus: 'approved',
    reviewedAt: today(),
    reviewer: site.author,
    published: 'true',
  });
  await mkdir(path.join(root, shelf.online), { recursive: true });
  await writeFigures(target, figures);
  await writeFile(path.join(root, target), approved);
  await rm(path.join(root, draft.file));
  await removeOldFigures(draft.file, target, [...figures.keys()], online, others);
  console.log(`\n已核准，檔案移到 ${target}\n合併到 main 分支之後，${shelf.label}才會出現在網站上。`);
}

function describe(data: Article | Note): string {
  return 'book' in data
    ? `閱讀筆記：${data.title}\n書籍：《${data.book.title}》`
    : `文章：${data.title}（${data.englishTitle}）\n分類：${getCategory(data.category).name}`;
}

/** 文章的插圖：代號 → SVG 內容。檔案是否存在，已經由文章檢查確認 */
async function readFigures(articleFile: string, body: string): Promise<Map<string, string>> {
  const figures = new Map<string, string>();
  for (const id of figureIds(body)) {
    const content = await readFigureSource(root, figureFile(articleFile, id));
    if (content === null) throw new UsageError(`找不到插圖 ${figureFile(articleFile, id)}。`);
    figures.set(id, content);
  }
  return figures;
}

async function writeFigures(articleFile: string, figures: Map<string, string>) {
  for (const [id, content] of figures) {
    const file = path.join(root, figureFile(articleFile, id));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}

function findFigureOwner(articles: Entry[], id: string): Entry | undefined {
  return articles.find(({ body }) => figureIds(body).includes(id));
}

/** 核准之後：移走草稿的插圖，並刪除新版本不再使用的公開插圖。其他文章還在用的都會保留 */
async function removeOldFigures(
  draftFile: string,
  target: string,
  ids: string[],
  online: Entry | undefined,
  others: Entry[],
) {
  // 其他草稿可能還沒寫完，無法解析，因此直接比對文字
  const folder = path.join(root, path.dirname(draftFile));
  const names = (await readdir(folder)).filter((name) => /\.mdx?$/.test(name));
  const drafts = await Promise.all(names.map((name) => readFile(path.join(folder, name), 'utf8')));
  for (const id of ids) {
    const inUse = drafts.some((source) => new RegExp(`figure:${id}(?![a-z0-9-])`).test(source));
    if (!inUse) await rm(path.join(root, figureFile(draftFile, id)));
  }
  for (const id of figureIds(online?.body ?? '')) {
    if (ids.includes(id) || findFigureOwner(others, id)) continue;
    await rm(path.join(root, figureFile(target, id)), { force: true });
  }
}

type Ask = (question: string) => Promise<string>;

/** 逐行讀取回答；輸入中斷時視為空白，不會當成同意 */
function createPrompt() {
  const reader = createInterface({ input: process.stdin });
  const answers = reader[Symbol.asyncIterator]();
  const ask: Ask = async (question) => {
    process.stdout.write(question);
    const { value, done } = await answers.next();
    return done ? '' : value.trim();
  };
  return { ask, close: () => reader.close() };
}

if (import.meta.main) {
  const isNote = process.argv[2] === '--note';
  const shelf = isNote ? noteShelf : articleShelf;
  const [command, slug] = process.argv.slice(isNote ? 3 : 2);
  const { ask, close } = createPrompt();
  try {
    if (!command) await list(shelf);
    else if (command === 'new' && !isNote) await create(shelf, ask);
    else if (command === 'revise' && slug) await revise(shelf, slug);
    else if (command === 'approve' && slug) await approve(shelf, slug, ask);
    else throw new UsageError(`用法：npm run ${isNote ? 'note [' : 'article [new | '}revise <slug> | approve <slug>]`);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  } finally {
    close();
  }
}
