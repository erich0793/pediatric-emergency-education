import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { findBodyProblems } from './body-rules.ts';
import { findFigureFileProblems, findFigureFolderProblems } from './figures.ts';
import { findHandoutProblems } from './handout.ts';
import { articleSchema, type Article } from './schema.ts';

export interface ScannedArticle {
  /** 相對於專案根目錄的路徑，一律使用 / */
  file: string;
  data: Article;
  body: string;
}

export interface Problem {
  file: string;
  message: string;
}

export interface ScanResult {
  articles: ScannedArticle[];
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
): Promise<ScanResult> {
  const files = (await Promise.all(sources.map((source) => listFiles(root, source)))).flat();
  const articles: ScannedArticle[] = [];
  const problems: Problem[] = [];

  for (const file of files) {
    const result = await readArticle(root, file);
    problems.push(...result.messages.map((message) => ({ file, message })));
    if (result.article) articles.push(result.article);
  }

  for (const source of sources) {
    const inFolder = articles.filter(({ file }) => path.posix.dirname(file) === source);
    problems.push(...(await findFigureFolderProblems(root, source, inFolder)));
  }
  problems.push(...findAddressConflicts(articles));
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

async function readArticle(
  root: string,
  file: string,
): Promise<{ article?: ScannedArticle; messages: string[] }> {
  const source = await readFile(path.join(root, file), 'utf8');

  let parsed;
  try {
    parsed = parseFrontmatter(source);
  } catch (error) {
    return { messages: [`文章開頭的設定區（front matter）格式錯誤：${firstLine(error)}`] };
  }

  const result = articleSchema.safeParse(parsed.frontmatter);
  if (!result.success) {
    return {
      messages: result.error.issues.map((issue) => {
        const field = issue.path.join('.');
        return field ? `${field}：${issue.message}` : issue.message;
      }),
    };
  }

  const article: ScannedArticle = { file, data: result.data, body: parsed.content.trim() };
  const messages = [
    ...findBodyProblems(article.body, article.data),
    ...findHandoutProblems(article.body),
    ...(await findFigureFileProblems(root, file, article.body)),
  ];
  const unfinished = source.split('【待填寫').length - 1;
  if (unfinished > 0) messages.push(`還有 ${unfinished} 處【待填寫】沒有完成`);
  const expectedSlug = path.posix.basename(file).replace(/\.mdx?$/, '');
  if (article.data.slug !== expectedSlug) {
    messages.push(`slug「${article.data.slug}」必須與檔名「${expectedSlug}」相同`);
  }
  return { article, messages };
}

/** 兩篇文章不可使用相同網址，包含舊網址（aliases） */
function findAddressConflicts(articles: ScannedArticle[]): Problem[] {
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
