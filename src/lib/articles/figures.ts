import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createFigureSvg, findSvgProblems, type SvgElement } from '../markdown/figure-svg.ts';
import { findFigures, type Figure } from '../markdown/figures.ts';
import { parseMarkdown } from '../markdown/parse.ts';
import type { Article } from './schema.ts';

/**
 * 插圖檔案
 *
 * 插圖放在文章資料夾旁邊的 figures，公開與審稿的規則因此和文章完全相同：
 *
 * src/content/articles/  →  src/content/figures/代號.svg   公開
 * private/articles/      →  private/figures/代號.svg       審稿
 *
 * 公開的文章只會讀取公開的插圖，不會改用 private 的檔案；草稿也只讀取 private 的插圖。
 */
export function figureFile(articleFile: string, id: string): string {
  const folder = path.join(path.dirname(articleFile), '..', 'figures');
  return path.join(folder, `${id}.svg`).split(path.sep).join('/');
}

/** 文章使用的插圖代號，不重複 */
export function figureIds(body: string): string[] {
  return [...new Set(findFigures(parseMarkdown(body)).map(({ id }) => id))];
}

/** 找不到檔案時回傳 null */
export async function readFigureSource(root: string, file: string): Promise<string | null> {
  return readFile(path.join(root, file), 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

/** 一篇文章的插圖是否都存在，而且可以安全地放進網頁 */
export async function findFigureFileProblems(
  root: string,
  file: string,
  body: string,
): Promise<string[]> {
  const problems: string[] = [];
  for (const id of figureIds(body)) {
    const target = figureFile(file, id);
    const source = await readFigureSource(root, target);
    if (source === null) problems.push(`找不到插圖 ${target}`);
    else problems.push(...findSvgProblems(source).map((problem) => `插圖 ${target}：${problem}`));
  }
  return problems;
}

/**
 * 公開的插圖資料夾只能放文章正在使用的插圖，還沒有核准的圖才不會混進公開的 repository。
 *
 * 已封存的文章也算使用中：緊急下架時只需要修改文章的狀態，不會因為插圖而無法發布。
 */
export async function findFigureFolderProblems(
  root: string,
  source: string,
  articles: { data: Pick<Article, 'reviewStatus'>; body: string }[],
): Promise<{ file: string; message: string }[]> {
  if (source.startsWith('private/')) return [];
  const folder = path.posix.join(path.posix.dirname(source), 'figures');
  const names = await readdir(path.join(root, folder)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const used = new Set(
    articles
      .filter(({ data }) => data.reviewStatus === 'approved' || data.reviewStatus === 'archived')
      .flatMap(({ body }) => figureIds(body))
      .map((id) => `${id}.svg`),
  );
  return names
    .filter((name) => name !== '.gitkeep' && !used.has(name))
    .sort()
    .map((name) => ({
      file: `${folder}/${name}`,
      message: '沒有被公開文章使用，請刪除；尚未核准的插圖請放在 private/figures',
    }));
}

/** 建置時使用：讀取插圖並轉換成網頁元素。articlePath 是文章檔案的完整路徑 */
export function loadFigureSvg(articlePath: string, { id, alt }: Figure, prefix: string): SvgElement {
  return createFigureSvg(readFileSync(figureFile(articlePath, id), 'utf8'), { prefix, label: alt });
}
