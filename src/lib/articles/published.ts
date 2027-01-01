import { getCollection, type CollectionEntry } from 'astro:content';
import { contentModes, resolveContentMode } from '../../config/content-mode.ts';
import { isPublishable } from './schema.ts';

export type ArticleEntry = CollectionEntry<'articles'>;
export type NoteEntry = CollectionEntry<'notes'>;

const { showUnapproved } = contentModes[resolveContentMode()];
const isVisible = ({ data }: ArticleEntry | NoteEntry) => showUnapproved || isPublishable(data);

/**
 * 發布閘門（第二道）
 *
 * 所有頁面、搜尋索引、Sitemap、RSS 與 QR code 都只能透過這裡的函式取得文章，
 * 不可直接呼叫 getCollection。即使第一道閘門失效，這裡仍會再次過濾。
 */
export async function getArticles(): Promise<ArticleEntry[]> {
  const entries = await getCollection('articles', isVisible);
  return entries.sort(
    (a, b) =>
      (a.data.homeOrder ?? Infinity) - (b.data.homeOrder ?? Infinity) ||
      a.data.title.localeCompare(b.data.title, 'zh-Hant'),
  );
}

/** 閱讀筆記，最近更新的排在前面。沒有公開的筆記時，網站不會出現任何入口 */
export async function getNotes(): Promise<NoteEntry[]> {
  const entries = await getCollection('notes', isVisible);
  return entries.sort(
    (a, b) =>
      b.data.updatedAt.localeCompare(a.data.updatedAt) ||
      a.data.title.localeCompare(b.data.title, 'zh-Hant'),
  );
}
