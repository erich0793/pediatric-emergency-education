import { getCollection, type CollectionEntry } from 'astro:content';
import { contentModes, resolveContentMode } from '../../config/content-mode.ts';
import { isPublishable } from './schema.ts';

export type ArticleEntry = CollectionEntry<'articles'>;

/**
 * 發布閘門（第二道）
 *
 * 所有頁面、搜尋索引、Sitemap、RSS 與 QR code 都只能透過這個函式取得文章，
 * 不可直接呼叫 getCollection。即使第一道閘門失效，這裡仍會再次過濾。
 */
export async function getArticles(): Promise<ArticleEntry[]> {
  const { showUnapproved } = contentModes[resolveContentMode()];
  const entries = await getCollection(
    'articles',
    ({ data }) => showUnapproved || isPublishable(data),
  );
  return entries.sort(
    (a, b) =>
      (a.data.homeOrder ?? Infinity) - (b.data.homeOrder ?? Infinity) ||
      a.data.title.localeCompare(b.data.title, 'zh-Hant'),
  );
}
