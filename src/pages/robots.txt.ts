import type { APIRoute } from 'astro';
import { toAbsoluteUrl } from '../lib/url.ts';

/**
 * 注意：搜尋引擎只讀取網域根目錄的 robots.txt。
 * 網站放在 GitHub Pages 的子路徑時，這個檔案不會被讀取；改用自訂網域後才會生效。
 */
export const GET: APIRoute = () =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${toAbsoluteUrl('/sitemap.xml')}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
