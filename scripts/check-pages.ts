/**
 * 發布前確認 GitHub Pages 已經啟用，而且實際網址與網站設定相同。
 * 網址不一致時，QR code 會指向錯誤的位置，因此必須在發布之前擋下來。
 *
 * 由 GitHub Actions 執行，需要環境變數 GITHUB_REPOSITORY 與 GITHUB_TOKEN。
 */
import { resolveDeployment } from '../src/config/deployment.ts';
import { report } from './lib/report.ts';

export interface PagesSettings {
  html_url: string | null;
  build_type: string | null;
}

/** settings 為 null 代表尚未啟用 GitHub Pages */
export function findPagesProblems(settings: PagesSettings | null, expectedUrl: string): string[] {
  if (!settings) {
    return ['尚未啟用 GitHub Pages。請到 Settings → Pages，把 Source 設為 GitHub Actions，再依照 docs/deploy-github-pages.md 重新發布'];
  }
  const problems: string[] = [];
  if (settings.build_type !== 'workflow') {
    problems.push('Settings → Pages 的 Source 必須是 GitHub Actions，否則會繞過發布前的檢查');
  }
  if (settings.html_url && normalize(settings.html_url) !== normalize(expectedUrl)) {
    problems.push(
      `GitHub Pages 的網址是 ${settings.html_url}，但網站設定為 ${expectedUrl}。使用自訂網域時，請設定 repository variable SITE_URL（見 docs/site-settings.md）`,
    );
  }
  return problems;
}

/** 自訂網域還沒有啟用 HTTPS 時，GitHub 會回傳 http，這裡只比較位置 */
function normalize(url: string): string {
  return url.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

async function readSettings(): Promise<PagesSettings | null> {
  const { GITHUB_API_URL = 'https://api.github.com', GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/pages`, {
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${GITHUB_TOKEN}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`無法讀取 GitHub Pages 設定（HTTP ${response.status}）`);
  return (await response.json()) as PagesSettings;
}

if (import.meta.main) {
  const { site, base } = resolveDeployment();
  const url = site + (base === '/' ? '/' : `${base}/`);
  report('GitHub Pages 設定', findPagesProblems(await readSettings(), url), `網址是 ${url}`);
}
