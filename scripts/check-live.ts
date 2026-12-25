/**
 * 發布後確認線上網站與測試過的檔案完全相同。
 *
 * 用法：npm run check:live
 *       npm run check:live -- https://example.com/ dist
 *
 * 逐一下載每個檔案並比對內容，也確認不存在的頁面會回傳 404。
 * GitHub Pages 更新需要一點時間，因此不一致時會重試，最多約 3 分鐘。
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { resolveDeployment } from '../src/config/deployment.ts';
import { root } from './lib/git.ts';
import { report } from './lib/report.ts';

/** 回傳與本機檔案不一致的項目 */
export async function findLiveProblems(url: string, directory: string): Promise<string[]> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

  const results = await Promise.all([
    ...files.map(async (file) => {
      const name = path.relative(directory, file).split(path.sep).join('/');
      const address = name.replace(/(^|\/)index\.html$/, '$1');
      const [response, expected] = await Promise.all([request(url + address), readFile(file)]);
      if (typeof response === 'string') return `${url}${address}：${response}`;
      if (response.status !== 200) return `${url}${address}：HTTP ${response.status}`;
      const actual = Buffer.from(await response.arrayBuffer());
      return actual.equals(expected) ? null : `${url}${address}：內容與測試過的檔案不同`;
    }),
    request(`${url}articles/this-page-does-not-exist/`).then((response) => {
      const status = typeof response === 'string' ? response : `HTTP ${response.status}`;
      return status === 'HTTP 404' ? null : `不存在的頁面應該回傳 404，目前是：${status}`;
    }),
  ]);
  return results.filter((problem) => problem !== null);
}

/** 加上不重複的參數，避免拿到舊的快取 */
async function request(address: string): Promise<Response | string> {
  try {
    return await fetch(`${address}?check=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    return `無法連線（${error instanceof Error ? error.message : error}）`;
  }
}

if (import.meta.main) {
  const { site, base } = resolveDeployment();
  const [address = site + base, directory = 'dist'] = process.argv.slice(2);
  const url = address.replace(/\/*$/, '/');
  const target = path.resolve(root, directory);

  let problems = await findLiveProblems(url, target);
  for (let attempt = 1; problems.length > 0 && attempt <= 9; attempt += 1) {
    console.log(`第 ${attempt} 次檢查有 ${problems.length} 個檔案尚未更新，20 秒後重試`);
    await wait(20_000);
    problems = await findLiveProblems(url, target);
  }
  report('線上網站檢查', problems, `${url} 與測試過的檔案完全相同`);
}
