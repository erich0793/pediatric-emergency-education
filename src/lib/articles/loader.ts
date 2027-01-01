import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob, type Loader } from 'astro/loaders';
import { contentModes, type ContentMode } from '../../config/content-mode.ts';
import { formatProblems, scanArticles, scanNotes } from './scan.ts';
import { isPublishable } from './schema.ts';

/**
 * 發布閘門（第一道），疾病文章與閱讀筆記共用
 *
 * 建置時先驗證所有文章，再只把「已核准且已發布」的檔案交給 Astro。
 * 未核准的文章在這一步就被排除，Astro 完全不會讀到內容，
 * 因此不可能出現在頁面、搜尋索引、Sitemap、RSS 或任何輸出檔案。
 *
 * 只有審稿預覽模式（只能在自己的電腦執行）會顯示未核准文章。
 */
export function reviewedArticles(mode: ContentMode): Loader {
  return reviewedEntries(mode, '文章', contentModes[mode].sources, scanArticles);
}

export function reviewedNotes(mode: ContentMode): Loader {
  return reviewedEntries(mode, '閱讀筆記', contentModes[mode].notes, scanNotes);
}

function reviewedEntries(
  mode: ContentMode,
  label: string,
  sources: readonly string[],
  scan: typeof scanArticles | typeof scanNotes,
): Loader {
  const { showUnapproved } = contentModes[mode];

  return {
    name: 'reviewed-entries',
    async load(context) {
      const root = fileURLToPath(context.config.root);

      const sync = async () => {
        const { articles, problems } = await scan(root, sources);
        if (problems.length > 0) {
          const report = `${label}檢查未通過：\n${formatProblems(problems)}`;
          // 審稿時仍讓醫師看到畫面，其他情況一律停止建置。
          if (!showUnapproved) throw new Error(report);
          context.logger.warn(report);
        }

        const allowed = articles.filter(({ data }) => showUnapproved || isPublishable(data));
        context.logger.info(`共 ${articles.length} 篇${label}，本次輸出 ${allowed.length} 篇`);

        if (allowed.length === 0) {
          context.store.clear();
          return;
        }
        const loader = glob({
          base: '.',
          pattern: allowed.map(({ file }) => file),
          generateId: ({ data }) => String(data.slug),
        });
        // 檔案異動由下方自行監看，確保每次更新都重新經過閘門。
        await loader.load({ ...context, watcher: undefined });
      };

      await sync();

      const { watcher } = context;
      if (!watcher) return;
      const folders = sources.map((source) => path.join(root, source));
      watcher.add(folders);
      const onChange = async (changed: string) => {
        const isArticle =
          /\.mdx?$/.test(changed) &&
          folders.some((folder) => changed.startsWith(folder + path.sep));
        if (!isArticle) return;
        await sync().catch((error: Error) => context.logger.error(error.message));
      };
      watcher.on('add', onChange);
      watcher.on('change', onChange);
      watcher.on('unlink', onChange);
    },
  };
}
