import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { findLiveProblems } from '../../scripts/check-live.ts';
import { findPagesProblems } from '../../scripts/check-pages.ts';
import { serve } from '../../scripts/serve.ts';

describe('發布前：GitHub Pages 設定', () => {
  const url = 'https://owner.github.io/site/';

  test('已啟用而且網址相同', () => {
    expect(findPagesProblems({ html_url: url, build_type: 'workflow' }, url)).toEqual([]);
    expect(findPagesProblems({ html_url: 'http://Owner.github.io/site', build_type: 'workflow' }, url)).toEqual([]);
  });

  test('尚未啟用時說明如何啟用', () => {
    expect(findPagesProblems(null, url).join()).toContain('Settings → Pages');
  });

  test('來源不是 GitHub Actions，或網址不同時停止發布', () => {
    expect(findPagesProblems({ html_url: url, build_type: 'legacy' }, url)).toHaveLength(1);
    expect(findPagesProblems({ html_url: 'https://example.com/', build_type: 'workflow' }, url).join()).toContain('SITE_URL');
  });
});

test('發布後：抓出沒有更新、遺漏與沒有回傳 404 的頁面', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'live-'));
  const [tested, online] = ['tested', 'online'].map((name) => path.join(directory, name)) as [string, string];
  const write = async (target: string, files: Record<string, string>) => {
    for (const [file, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(target, file)), { recursive: true });
      await writeFile(path.join(target, file), content);
    }
  };
  const files = { '404.html': '找不到', 'index.html': '首頁', 'about/index.html': '關於', 'a.png': 'x' };
  await write(tested, files);
  await write(online, files);
  const server = await serve(online, '/site');
  try {
    expect(await findLiveProblems(server.url, tested)).toEqual([]);

    await writeFile(path.join(online, 'index.html'), '舊的首頁');
    await rm(path.join(online, 'about'), { recursive: true });
    await write(online, { 'articles/this-page-does-not-exist/index.html': '' });
    const problems = (await findLiveProblems(server.url, tested)).join('\n');
    expect(problems).toContain(`${server.url}：內容與測試過的檔案不同`);
    expect(problems).toContain(`${server.url}about/：HTTP 404`);
    expect(problems).toContain('應該回傳 404');
  } finally {
    server.close();
    await rm(directory, { recursive: true });
  }
});
