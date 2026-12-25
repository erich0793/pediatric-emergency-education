import { site } from './site.ts';

type Environment = Record<string, string | undefined>;

/**
 * 決定網站的網址與路徑，依序使用：
 *
 * 1. SITE_URL（與 BASE_PATH）：自訂網域。只填 SITE_URL 時，網站放在網域根目錄。
 * 2. GITHUB_REPOSITORY：GitHub Actions 自動提供，因此 repository 改名或搬家後不必改程式。
 * 3. site.ts 的預設值：在自己的電腦執行時使用。
 */
export function resolveDeployment(env: Environment = process.env) {
  const siteUrl = env.SITE_URL?.trim();
  if (siteUrl) return parseLocation(siteUrl, env.BASE_PATH?.trim() || '/');

  const [owner, name] = env.GITHUB_REPOSITORY?.split('/') ?? [];
  if (owner && name) {
    const host = `${owner}.github.io`.toLowerCase();
    return parseLocation(`https://${host}`, name.toLowerCase() === host ? '/' : name);
  }

  return parseLocation(site.defaultSiteUrl, site.defaultBasePath);
}

function parseLocation(siteUrl: string, basePath: string) {
  const url = new URL(siteUrl);
  if (url.protocol !== 'https:') {
    throw new Error(`SITE_URL 必須以 https:// 開頭，目前是：${siteUrl}`);
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`SITE_URL 只能填網域，路徑請填在 BASE_PATH。目前是：${siteUrl}`);
  }
  // 統一成 "/" 或 "/some-path"（開頭有斜線、結尾沒有斜線）
  const path = basePath.replace(/^\/+|\/+$/g, '');
  return { site: url.origin, base: `/${path}` };
}
