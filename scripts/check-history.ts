/**
 * 與目前的公開版本比較，確認兩件事：
 *
 * 1. 公開過的文章網址仍然有效。QR code 會印成紙本，網址失效就無法補救。
 * 2. 公開中的文章內容有修改時，已經更新版本號並重新審閱。
 *
 * 用法：npm run check:history
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { figureFile, figureIds } from '../src/lib/articles/figures.ts';
import { baseRef, git, lines, root } from './lib/git.ts';
import { report } from './lib/report.ts';

/** 疾病文章與閱讀筆記各自比較，代號相同也不會混在一起 */
const folders = ['src/content/articles', 'src/content/notes'];

export interface ArticleVersion {
  slug: string;
  aliases: string[];
  version: string;
  reviewStatus: string;
  reviewedAt: string | null;
  published: boolean;
  body: string;
}

export function compareArticles(before: ArticleVersion[], after: ArticleVersion[]): string[] {
  const problems: string[] = [];
  for (const previous of before) {
    // 已封存的文章以前公開過，網址同樣必須保留
    if (!isPublic(previous) && previous.reviewStatus !== 'archived') continue;

    const findByAddress = (address: string) =>
      after.find(({ slug, aliases }) => slug === address || aliases.includes(address));

    for (const address of [previous.slug, ...previous.aliases]) {
      if (!findByAddress(address)) {
        problems.push(
          `網址「${address}」曾經公開，不可以消失。改網址時請把舊的 slug 加到 aliases；停止提供時請把狀態改為 archived`,
        );
      }
    }

    const current = findByAddress(previous.slug);
    if (!current || !isPublic(current) || current.body === previous.body) continue;

    if (compareVersions(current.version, previous.version) <= 0) {
      problems.push(`「${current.slug}」內容有修改，版本號必須大於 ${previous.version}`);
    }
    if ((current.reviewedAt ?? '') < (previous.reviewedAt ?? '')) {
      problems.push(`「${current.slug}」的審閱日期不可以早於上一版`);
    }
  }
  return problems;
}

export function compareVersions(a: string, b: string): number {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number));
  for (const index of [0, 1, 2]) {
    const difference = (left?.[index] ?? 0) - (right?.[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function isPublic({ reviewStatus, published }: ArticleVersion): boolean {
  return reviewStatus === 'approved' && published;
}

function readArticlesAt(ref: string, folder: string): ArticleVersion[] {
  return lines(git('ls-tree', '-r', '--name-only', ref, '--', folder))
    .filter(isArticle)
    .map((file) =>
      parseVersion(git('show', `${ref}:${file}`), (id) => showFigure(ref, figureFile(file, id))),
    );
}

function readCurrentArticles(folder: string): ArticleVersion[] {
  return lines(git('ls-files', '--cached', '--others', '--exclude-standard', '--', folder))
    .filter((file) => isArticle(file) && existsSync(path.join(root, file)))
    .map((file) =>
      parseVersion(readFileSync(path.join(root, file), 'utf8'), (id) => {
        const figure = path.join(root, figureFile(file, id));
        return existsSync(figure) ? readFileSync(figure, 'utf8').trim() : '';
      }),
    );
}

/** 當時沒有這個檔案時視為空白 */
function showFigure(ref: string, file: string): string {
  return git('ls-tree', '--name-only', ref, '--', file) ? git('show', `${ref}:${file}`) : '';
}

function isArticle(file: string): boolean {
  return /\.mdx?$/.test(file);
}

/** 舊版文章可能不符合新的格式規則，因此只取出需要比較的欄位；格式由 check:content 檢查 */
export function parseVersion(
  source: string,
  readFigure: (id: string) => string = () => '',
): ArticleVersion {
  const { frontmatter: data, content: body } = parseFrontmatter(source);
  const date = data.reviewedAt instanceof Date ? data.reviewedAt.toISOString().slice(0, 10) : data.reviewedAt;
  // 其他欄位（摘要、重點、參考資料等）也算內容，一併放進 body 比較
  const { slug, aliases, version, reviewStatus, reviewedAt, reviewer, published, ...content } = data;
  return {
    slug: String(slug),
    aliases: Array.isArray(aliases) ? aliases.map(String) : [],
    version: String(version),
    reviewStatus: String(reviewStatus),
    reviewedAt: date ? String(date) : null,
    published: published === true,
    // 插圖也是醫學內容：只換圖、不改文字時，同樣要更新版本並重新審閱
    body: JSON.stringify(content) + body.trim() + figureIds(body).map(readFigure).join(''),
  };
}

if (import.meta.main) {
  const base = baseRef();
  if (!base) {
    console.log('✓ 歷史檢查：沒有可以比較的舊版本，略過');
  } else {
    const before = folders.map((folder) => readArticlesAt(base, folder));
    report(
      '歷史檢查',
      folders.flatMap((folder, index) => compareArticles(before[index]!, readCurrentArticles(folder))),
      `已和 ${base} 的 ${before.flat().length} 篇文章比較，全部通過`,
    );
  }
}
