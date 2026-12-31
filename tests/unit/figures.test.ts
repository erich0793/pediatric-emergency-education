import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { extractPassages, findBodyProblems, toPlainText } from '../../src/lib/articles/body-rules.ts';
import { findFigureFileProblems, findFigureFolderProblems } from '../../src/lib/articles/figures.ts';
import { findHandoutProblems } from '../../src/lib/articles/handout.ts';
import { articleSchema } from '../../src/lib/articles/schema.ts';
import { createFigureSvg, findSvgProblems } from '../../src/lib/markdown/figure-svg.ts';
import { articleData, validBody } from '../support/article.ts';

const image = (alt: string, url: string, caption = '') =>
  `${'!'}[${alt}](${url}${caption && ` "${caption}"`})`;
const figure = image('替代文字', 'figure:sample', '圖說文字');
const tag = (name: string, attributes = '', content = '') =>
  `<${name} ${attributes}>${content}</${name}>`;
const svg = (content: string, attributes = 'viewBox="0 0 10 10"') => tag('svg', attributes, content);
const heading = '## 為什麼會出現這些症狀？\n\n';
const withText = (text: string) => validBody.replace(`${heading}說明文字。`, () => heading + text);

describe('插圖的寫法', () => {
  const check = (text: string) =>
    findBodyProblems(withText(text), articleSchema.parse(articleData())).join();

  test('單獨一段，而且有替代文字與圖說', () => {
    expect(check(`說明。\n\n${figure}`)).toBe('');
  });

  test.each([
    ['沒有替代文字', image('', 'figure:sample', '圖說'), '缺少替代文字'],
    ['沒有圖說', image('替代文字', 'figure:sample'), '缺少圖說'],
    ['和文字放在同一段', `說明文字${figure}`, '必須單獨一段'],
    ['代號格式錯誤', image('替代文字', 'figure:Sample', '圖說'), '只能使用小寫英文'],
    ['代號含有路徑', image('替代文字', 'figure:../sample', '圖說'), '只能使用小寫英文'],
    ['外部圖片', image('替代文字', 'https://example.com/a.png', '圖說'), '只能使用自行製作的插圖'],
    ['圖說放了引用', image('替代文字', 'figure:sample', '圖說 [@ref-one]'), '不能放引用'],
  ])('擋下：%s', (_, text, message) => {
    expect(check(text)).toContain(message);
  });

  test('不能放在就醫警訊，單張才能完整列印', () => {
    const body = `${validBody}\n${figure}\n`;
    expect(findBodyProblems(body, articleSchema.parse(articleData()))).toEqual([]);
    expect(findHandoutProblems(body).join()).toContain('無法印成一頁單張');
  });

  test('搜尋得到圖說，但不包含看不到的替代文字', () => {
    const body = withText(figure);
    expect(extractPassages(body)).toContainEqual({ id: 'why-symptoms', text: '圖說文字' });
    expect(JSON.stringify(extractPassages(body)) + toPlainText(body)).not.toContain('替代文字');
  });
});

describe('SVG 檔', () => {
  test('接受一般的線條圖', () => {
    const source = `<?xml version="1.0"?>\n${svg(tag('g', 'id="a"') + tag('text', 'x="1" fill="#16283a"', '標籤 8:30') + tag('path', 'd="M0 0" marker-end="url(#a)"'), 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"')}\n`;
    expect(findSvgProblems(source)).toEqual([]);
  });

  test.each([
    ['script', svg(tag('script', '', 'x')), '不可以使用 script'],
    ['大小寫不同的 script', svg(tag('SCRIPT')), '不可以使用 SCRIPT'],
    ['foreignObject', svg(tag('foreignObject')), '不可以使用 foreignObject'],
    ['style 元素', svg(tag('style')), '不可以使用 style'],
    ['style 屬性', svg(tag('g', 'style="fill:red"')), '不可以使用 style'],
    ['事件屬性', svg(tag('g', 'onclick="x"')), '事件屬性 onclick'],
    ['外部連結', svg(tag('use', 'href="https://example.com/#a"')), '外部連結'],
    ['用編碼隱藏的連結', svg(tag('g', 'fill="&#117;rl(//example.com)"')), '外部連結'],
    ['內嵌圖片', svg(tag('image', 'x="1"')), '不可以使用 image'],
    ['沒有 viewBox', svg('', 'width="10"'), 'viewBox'],
    ['id 重複', svg(tag('g', 'id="a"').repeat(2)), 'id「a」重複'],
    ['連到不存在的 id', svg(tag('g', 'fill="url(#none)"')), '找不到 id「none」'],
    ['標籤沒有關閉', svg('<g>'), '不是完整的 SVG'],
    ['超過 15 KB', svg(tag('path', `d="${'1 '.repeat(8000)}"`)), '不可以超過 15 KB'],
  ])('擋下：%s', (_, source, message) => {
    expect(findSvgProblems(source).join()).toContain(message);
  });

  test('所有 id 加上前綴，只留下文章的替代文字', () => {
    const source = svg(tag('title', '', '檔案標題') + tag('g', 'id="a"') + tag('path', 'fill="url(#a)"'), 'viewBox="0 0 1 1" width="5"');
    const result = createFigureSvg(source, { prefix: 'figure-2', label: '替代文字' });
    expect(result.properties).toEqual({ viewBox: '0 0 1 1', role: 'img', ariaLabel: '替代文字' });
    const text = JSON.stringify(result);
    expect(text).toContain('"id":"figure-2-a"');
    expect(text).toContain('url(#figure-2-a)');
    expect(text).not.toContain('檔案標題');
  });

  test('沒有通過檢查的檔案無法轉換', () => {
    expect(() => createFigureSvg(svg(tag('script')), { prefix: 'x', label: 'x' })).toThrow('script');
  });
});

describe('插圖檔案的位置', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'figures-'));
    for (const folder of ['src/content/figures', 'private/figures']) {
      await mkdir(path.join(root, folder), { recursive: true });
    }
    await writeFile(path.join(root, 'private/figures/sample.svg'), svg(''));
  });
  afterEach(() => rm(root, { recursive: true }));

  test('公開的文章不會改用審稿資料夾的插圖', async () => {
    const body = withText(figure);
    expect(await findFigureFileProblems(root, 'private/articles/a.md', body)).toEqual([]);
    expect(await findFigureFileProblems(root, 'src/content/articles/a.md', body)).toEqual([
      '找不到插圖 src/content/figures/sample.svg',
    ]);
  });

  test('公開資料夾只能放已核准或已封存文章使用的插圖', async () => {
    await writeFile(path.join(root, 'src/content/figures/sample.svg'), svg(''));
    const check = async (reviewStatus: 'approved' | 'archived' | 'pending_review') => {
      const articles = [{ data: { reviewStatus }, body: withText(figure) }];
      return (await findFigureFolderProblems(root, 'src/content/articles', articles)).map(({ file }) => file);
    };
    expect(await check('approved')).toEqual([]);
    expect(await check('archived')).toEqual([]);
    expect(await check('pending_review')).toEqual(['src/content/figures/sample.svg']);
    expect(await findFigureFolderProblems(root, 'private/articles', [])).toEqual([]);
  });
});
