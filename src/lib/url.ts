/**
 * 站內連結一律透過這裡產生，自動加上 GitHub Pages 的 base path。
 * 頁面中不要直接寫 "/articles/"，否則部署到子路徑後會失效。
 */
export function toPath(path: string): string {
  return import.meta.env.BASE_URL + path.replace(/^\//, '');
}

export function toAbsoluteUrl(path: string): string {
  return new URL(toPath(path), import.meta.env.SITE).href;
}

/** 文章的固定位置。QR code 會印成紙本，這個格式發布後不可更改。 */
export function articleRoute(slug: string): string {
  return `/articles/${slug}/`;
}

/** 症狀頁的位置。只有兩篇以上的文章時才會產生，見 lib/articles/symptoms.ts。 */
export function symptomRoute(id: string): string {
  return `/symptoms/${id}/`;
}

/** 閱讀筆記的列表與單篇。沒有公開的筆記時不會產生 */
export const NOTES_ROUTE = '/notes/';
export function noteRoute(slug: string): string {
  return `${NOTES_ROUTE}${slug}/`;
}

/** 一頁單張，給醫護人員列印 */
export function handoutRoute(slug: string): string {
  return `${articleRoute(slug)}handout/`;
}

export function qrRoute(slug: string): string {
  return `/qr/${slug}.png`;
}
