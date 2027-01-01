import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { findDistProblems } from '../../scripts/check-dist.ts';
import { REVIEW_WATERMARK } from '../../src/config/content-mode.ts';
import { createProject } from '../support/project.ts';

/** 故意破壞建置結果，確認 check:dist 真的抓得到每一種問題 */
type Change = (directory: string) => Promise<void>;

const edit = (file: string, from: string, to: string): Change => async (directory) => {
  const target = path.join(directory, file);
  const before = await readFile(target, 'utf8');
  if (!before.includes(from)) throw new Error(`測試沒有改到 ${file}`);
  await writeFile(target, before.replace(from, () => to));
};
const insert = (file: string, html: string) => edit(file, '</main>', `${html}</main>`);

const article = 'articles/sample-approved/index.html';
const removed = 'articles/sample-second/index.html';
const guide = 'articles/sample-guide/index.html';
const symptomPage = 'symptoms/fever/index.html';
const symptomLink = (label: string, route: string) =>
  `<a class="symptom" href="/pediatric-emergency-education/${route}">${label}</a>`;
const oldNote = 'notes/sample-old-note/index.html';
const handout = 'articles/sample-approved/handout/index.html';
const removedHandout = 'articles/sample-second/handout/index.html';

const cases: [name: string, change: Change, expected: string][] = [
  ['未核准文章的句子', insert('index.html', '<p>第一個測試重點UNAPPROVED-SENTINEL</p>'), 'index.html 含有未核准文章的內容'],
  ['未核准文章的網址', insert('privacy/index.html', '/articles/hidden-draft/'), 'privacy/index.html 含有未核准文章的內容'],
  ['未核准筆記的網址', insert('disclaimer/index.html', '/notes/hidden-note/'), 'disclaimer/index.html 含有未核准文章的內容'],
  ['遺漏已核准的筆記', (directory) => rm(path.join(directory, oldNote)), `缺少檔案：${oldNote}`],
  ['筆記列表多出連結', insert('notes/index.html', '<h2 class="card__title"><a href="/pediatric-emergency-education/about/">x</a></h2>'), 'notes/index.html：多出'],
  ['審稿預覽的字樣', insert('about/index.html', REVIEW_WATERMARK), 'about/index.html 含有審稿專用文字'],
  ['沒有填完的模板', insert(article, '【待填寫：內容】'), `${article} 含有審稿專用文字`],
  ['遺漏已核准的文章', (directory) => rm(path.join(directory, removed)), `缺少檔案：${removed}`],
  ['多出不明檔案', (directory) => writeFile(path.join(directory, 'draft.md'), ''), '不應該公開的檔案：draft.md'],
  ['無法開啟的連結', insert(article, '<a href="/pediatric-emergency-education/nothing/">x</a>'), '連結無法開啟'],
  ['沒有 base path 的連結', insert(article, '<a href="/articles/">x</a>'), '沒有包含網站路徑'],
  ['少了結尾斜線', insert(article, '<a href="/pediatric-emergency-education/articles">x</a>'), '少了斜線'],
  ['不存在的錨點', insert(article, '<a href="#nowhere">x</a>'), '找不到錨點：#nowhere'],
  ['個人聯絡連結', insert(article, '<a href="tel:119">x</a>'), '不允許的連結：tel:119'],
  ['第三方圖片', insert(article, '<img src="https://example.com/a.png" alt="">'), '第三方資源'],
  ['第三方內嵌頁面', insert(article, '<iframe title="x"></iframe>'), '不可嵌入外部內容'],
  ['Sitemap 多出網址', edit('sitemap.xml', '</urlset>', '<loc>https://x.test/</loc></urlset>'), 'sitemap.xml：多出 https://x.test/'],
  ['搜尋索引遺漏文章', edit('search-index.json', 'articles/sample-second/"', 'articles/other/"'), 'search-index.json：缺少'],
  ['搜尋結果連到不存在的段落', edit('search-index.json', '#when-to-seek-care', '#nowhere-2'), 'search-index.json：找不到錨點'],
  ['首頁出現未核准文章的症狀', insert('index.html', symptomLink('抽搐或昏倒', 'articles/')), '多出 抽搐或昏倒 /pediatric-emergency-education/articles/'],
  ['首頁的症狀名稱和連結不符', edit('index.html', '>起疹子<', '>燙傷<'), 'index.html 的症狀入口：缺少 起疹子'],
  ['症狀頁多出文章', insert(symptomPage, '<h3 class="card__title"><a href="/pediatric-emergency-education/articles/">x</a></h3>'), `${symptomPage}：多出`],
  ['指引類文章缺少自訂的段落', edit(guide, 'id="section-1"', 'id="removed"'), 'sample-guide 缺少段落：範例段落一要準備什麼？'],
  ['文章缺少插圖', edit(article, 'data-figure="sample-figure-two"', 'data-removed=""'), 'sample-approved 的插圖：缺少 sample-figure-two'],
  ['文章缺少段落', edit(article, 'id="when-to-seek-care"', 'id="removed"'), '缺少段落：哪些情況需要立即就醫？'],
  ['測試版可以被搜尋引擎收錄', edit('disclaimer/index.html', '<meta name="robots" content="noindex">', ''), '不應該被搜尋引擎收錄'],
  ['一頁單張缺少就醫警訊', edit(handout, '測試項目一', ''), 'sample-approved 的一頁單張缺少就醫警訊：測試項目一'],
  ['一頁單張可以被搜尋引擎收錄', edit(handout, '<meta name="robots" content="noindex">', ''), `${handout}：這一頁不應該被搜尋引擎收錄`],
  ['遺漏一頁單張', (directory) => rm(path.join(directory, removedHandout)), `缺少檔案：${removedHandout}`],
  ['QR code 總覽缺少文章', edit('qr-sheet/index.html', '「測試腸胃炎」', '「其他」'), 'QR code 總覽缺少文章：sample-second'],
  [
    'QR code 指向另一篇文章',
    (directory) => cp(path.join(directory, 'qr/sample-second.png'), path.join(directory, 'qr/sample-approved.png')),
    'qr/sample-approved.png 掃描結果是',
  ],
];

let project: Awaited<ReturnType<typeof createProject>>;
let cleanProblems: string[];
let brokenProblems: string;

beforeAll(async () => {
  project = await createProject({});
  const { code, output } = await project.build('fixtures');
  if (code !== 0) throw new Error(output);

  const directory = path.join(project.directory, 'dist-fixtures');
  cleanProblems = await findDistProblems('fixtures', directory);
  for (const [, change] of cases) await change(directory);
  brokenProblems = (await findDistProblems('fixtures', directory)).join('\n');
});

afterAll(() => project.remove());

test('正確的建置結果沒有問題', () => {
  expect(cleanProblems).toEqual([]);
});

test.each(cases)('抓出問題：%s', (_, __, expected) => {
  expect(brokenProblems).toContain(expected);
});
