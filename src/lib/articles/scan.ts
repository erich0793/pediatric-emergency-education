import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import type { z } from 'astro/zod';
import { noteSchema, type Note } from '../notes/schema.ts';
import { findBodyProblems, findNoteProblems } from './body-rules.ts';
import { findFigureFileProblems, findFigureFolderProblems } from './figures.ts';
import { findHandoutProblems } from './handout.ts';
import { articleSchema, type Article } from './schema.ts';

/** 讀取並通過格式檢查的一篇文章或閱讀筆記 */
export interface Scanned<Data> {
  /** 相對於專案根目錄的路徑，一律使用 / */
  file: string;
  data: Data;
  body: string;
}

export type ScannedArticle = Scanned<Article>;
export type ScannedNote = Scanned<Note>;

export interface Problem {
  file: string;
  message: string;
}

export interface ScanResult<Data> {
  articles: Scanned<Data>[];
  problems: Problem[];
}

/**
 * 讀取文章資料夾並驗證每一篇文章。
 *
 * 建置網站、檢查指令與測試都使用這個函式，確保所有地方套用同一套規則。
 * problems 只要不是空的，正式網站就不會建置。
 */
export async function scanArticles(
  root: string,
  sources: readonly string[],
): Promise<ScanResult<Article>> {
  const { articles, problems } = await scanFiles(root, sources, articleSchema, async (article) => [
    ...findBodyProblems(article.body, article.data),
    ...findHandoutProblems(article.body),
    ...(await findFigureFileProblems(root, article.file, article.body)),
  ]);

  for (const source of sources) {
    const inFolder = articles.filter(({ file }) => path.posix.dirname(file) === source);
    problems.push(...(await findFigureFolderProblems(root, source, inFolder)));
  }
  problems.push(...findAddressConflicts(articles));
  return { articles, problems };
}

/** 讀取閱讀筆記。沒有固定的段落、插圖與一頁單張，其他規則和文章相同 */
export async function scanNotes(
  root: string,
  sources: readonly string[],
): Promise<ScanResult<Note>> {
  const { articles, problems } = await scanFiles(root, sources, noteSchema, ({ body, data }) =>
    findNoteProblems(body, data),
  );
  problems.push(...findAddressConflicts(articles));
  return { articles, problems };
}

async function scanFiles<Data extends Article | Note>(
  root: string,
  sources: readonly string[],
  schema: z.ZodType<Data>,
  findProblems: (entry: Scanned<Data>) => string[] | Promise<string[]>,
): Promise<ScanResult<Data>> {
  const files = (await Promise.all(sources.map((source) => listFiles(root, source)))).flat();
  const articles: Scanned<Data>[] = [];
  const problems: Problem[] = [];

  for (const file of files) {
    const { article, messages } = await readEntry(root, file, schema);
    if (article) {
      articles.push(article);
      messages.unshift(...(await findProblems(article)));
    }
    problems.push(...messages.map((message) => ({ file, message })));
  }
  return { articles, problems };
}

async function listFiles(root: string, source: string): Promise<string[]> {
  const entries = await readdir(path.join(root, source), { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    },
  );
  return entries
    .filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name))
    .map((entry) => `${source}/${entry.name}`)
    .sort();
}

async function readEntry<Data extends Article | Note>(
  root: string,
  file: string,
  schema: z.ZodType<Data>,
): Promise<{ article?: Scanned<Data>; messages: string[] }> {
  const source = await readFile(path.join(root, file), 'utf8');

  let parsed;
  try {
    parsed = parseFrontmatter(source);
  } catch (error) {
    return { messages: [`文章開頭的設定區（front matter）格式錯誤：${firstLine(error)}`] };
  }

  const result = schema.safeParse(parsed.frontmatter);
  if (!result.success) {
    return {
      messages: result.error.issues.map((issue) => {
        const field = issue.path.join('.');
        return field ? `${field}：${issue.message}` : issue.message;
      }),
    };
  }

  const article = { file, data: result.data, body: parsed.content.trim() };
  const messages: string[] = [];
  const unfinished = source.split('【待填寫').length - 1;
  if (unfinished > 0) messages.push(`還有 ${unfinished} 處【待填寫】沒有完成`);
  const expectedSlug = path.posix.basename(file).replace(/\.mdx?$/, '');
  if (article.data.slug !== expectedSlug) {
    messages.push(`slug「${article.data.slug}」必須與檔名「${expectedSlug}」相同`);
  }
  return { article, messages };
}

/** 兩篇文章不可使用相同網址，包含舊網址（aliases） */
function findAddressConflicts(articles: Scanned<Article | Note>[]): Problem[] {
  const owners = new Map<string, string>();
  const problems: Problem[] = [];
  for (const { file, data } of articles) {
    for (const address of [data.slug, ...data.aliases]) {
      const owner = owners.get(address);
      if (owner) problems.push({ file, message: `網址「${address}」已被 ${owner} 使用` });
      else owners.set(address, file);
    }
  }
  return problems;
}

export function formatProblems(problems: Problem[]): string {
  return problems.map(({ file, message }) => `  • ${file}\n    ${message}`).join('\n');
}

function firstLine(error: unknown): string {
  return String(error instanceof Error ? error.message : error).split('\n')[0] ?? '';
}
