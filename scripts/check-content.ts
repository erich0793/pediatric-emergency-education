/**
 * 檢查文章與閱讀筆記的格式、引用、用語與審核狀態。
 *
 * 用法：npm run check:content   檢查會公開的內容（src/content/articles、src/content/notes）
 *       npm run check:drafts    檢查還在審稿的草稿（private/articles、private/notes）
 */
import { scanArticles, scanNotes, type Scanned } from '../src/lib/articles/scan.ts';
import { reviewStatusLabels, type Article } from '../src/lib/articles/schema.ts';
import type { Note } from '../src/lib/notes/schema.ts';
import { root } from './lib/git.ts';
import { report } from './lib/report.ts';

/** 這個資料夾在公開的 repository 內，只能放已核准或已封存的文章。 */
export function findStatusProblems(articles: Scanned<Article | Note>[]): string[] {
  return articles
    .filter(({ data }) => data.reviewStatus !== 'approved' && data.reviewStatus !== 'archived')
    .map(
      ({ file, data }) =>
        `${file}：狀態是「${reviewStatusLabels[data.reviewStatus]}」，尚未核准的內容請放在 private`,
    );
}

if (import.meta.main) {
  const drafts = process.argv.includes('--drafts');
  const folder = drafts ? 'private' : 'src/content';
  const [articles, notes] = await Promise.all([
    scanArticles(root, [`${folder}/articles`]),
    scanNotes(root, [`${folder}/notes`]),
  ]);
  report(
    drafts ? '草稿檢查' : '文章檢查',
    [
      ...[...articles.problems, ...notes.problems].map(({ file, message }) => `${file}：${message}`),
      ...(drafts ? [] : findStatusProblems([...articles.articles, ...notes.articles])),
    ],
    `${folder} 共 ${articles.articles.length} 篇文章、${notes.articles.length} 篇閱讀筆記，全部通過`,
  );
}
