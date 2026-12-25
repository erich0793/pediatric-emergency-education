import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

/** 這些規則保護發布閘門與部署路徑，新增程式時很容易不小心違反。 */
const root = path.resolve(import.meta.dirname, '../..');
const files = readdirSync(path.join(root, 'src'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(?:astro|ts)$/.test(entry.name))
  .map((entry) => {
    const file = path.join(entry.parentPath, entry.name);
    return { file: path.relative(root, file).split(path.sep).join('/'), text: readFileSync(file, 'utf8') };
  });
const matching = (pattern: RegExp) => files.filter(({ text }) => pattern.test(text)).map(({ file }) => file);

test('只有發布閘門可以直接讀取文章，其他頁面一律使用 getArticles', () => {
  expect(matching(/\b(?:getCollection|getEntry|getEntries|getLiveCollection)\b/)).toEqual([
    'src/lib/articles/published.ts',
  ]);
  expect(matching(/import\.meta\.glob/)).toEqual([]);
});

test('站內連結必須經過 toPath，不可以直接寫死路徑', () => {
  expect(matching(/\b(?:href|src|action)="\//)).toEqual([]);
});

test('不使用瀏覽器儲存空間、Cookie 或追蹤功能', () => {
  expect(matching(/localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon/)).toEqual([]);
});

test('Markdown 檢查與網站使用相同的語法設定', () => {
  const config = readFileSync(path.join(root, 'astro.config.mjs'), 'utf8');
  const parser = readFileSync(path.join(root, 'src/lib/markdown/parse.ts'), 'utf8');
  for (const text of [config, parser]) expect(text).toContain('remark-cjk-friendly');
});
