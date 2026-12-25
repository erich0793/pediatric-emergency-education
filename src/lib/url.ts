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

export function qrRoute(slug: string): string {
  return `/qr/${slug}.png`;
}
