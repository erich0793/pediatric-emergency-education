/**
 * 檢查文章的格式、引用、用語與審核狀態。
 *
 * 用法：npm run check:content   檢查會公開的文章（src/content/articles）
 *       npm run check:drafts    檢查還在審稿的草稿（private/articles）
 */
import { scanArticles, type ScannedArticle } from '../src/lib/articles/scan.ts';
import { reviewStatusLabels } from '../src/lib/articles/schema.ts';
import { root } from './lib/git.ts';
import { report } from './lib/report.ts';

/** 這個資料夾在公開的 repository 內，只能放已核准或已封存的文章。 */
export function findStatusProblems(articles: ScannedArticle[]): string[] {
  return articles
    .filter(({ data }) => data.reviewStatus !== 'approved' && data.reviewStatus !== 'archived')
    .map(
      ({ file, data }) =>
        `${file}：狀態是「${reviewStatusLabels[data.reviewStatus]}」，尚未核准的文章請放在 private/articles`,
    );
}

if (import.meta.main) {
  const drafts = process.argv.includes('--drafts');
  const source = drafts ? 'private/articles' : 'src/content/articles';
  const { articles, problems } = await scanArticles(root, [source]);
  report(
    drafts ? '草稿檢查' : '文章檢查',
    [
      ...problems.map(({ file, message }) => `${file}：${message}`),
      ...(drafts ? [] : findStatusProblems(articles)),
    ],
    `${source} 共 ${articles.length} 篇，全部通過`,
  );
}
