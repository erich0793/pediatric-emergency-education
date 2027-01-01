import { existsSync } from 'node:fs';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { approvalStatement, setFields } from '../../scripts/article.ts';
import { createProject } from '../support/project.ts';

/**
 * 真正執行建置，確認未核准的文章不可能出現在公開檔案。
 * 每個測試使用獨立的專案複本。
 */
const projects: Awaited<ReturnType<typeof createProject>>[] = [];
afterAll(() => Promise.all(projects.map((project) => project.remove())));

async function project(articles: Record<string, string>) {
  const created = await createProject(articles);
  projects.push(created);
  return created;
}

const fixture = (name: string) =>
  readFile(new URL(`../fixtures/articles/${name}.md`, import.meta.url), 'utf8');

const noteFixture = (name: string) =>
  readFile(new URL(`../fixtures/notes/${name}.md`, import.meta.url), 'utf8');

const rename = (source: string, slug: string, fields: Record<string, string> = {}) =>
  setFields(source, { slug, aliases: '[]', ...fields });

/** sample-approved 使用的插圖。少了插圖也會被擋下，就測不到原本要測的問題 */
async function sampleFigures(): Promise<Record<string, string>> {
  const files = ['sample-figure.svg', 'sample-figure-two.svg'].map(async (name) => [
    `src/content/figures/${name}`,
    await readFile(new URL(`../fixtures/figures/${name}`, import.meta.url), 'utf8'),
  ]);
  return Object.fromEntries(await Promise.all(files));
}

async function readAll(directory: string): Promise<string> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const contents = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.png'))
      .map((entry) => readFile(path.join(entry.parentPath, entry.name), 'utf8')),
  );
  return contents.join('\n');
}

describe.concurrent('發布閘門', () => {
  test('公開資料夾混入未核准的文章時，只會輸出已核准且發布的文章', async () => {
    const [approved, pending] = await Promise.all([fixture('sample-approved'), fixture('hidden-pending')]);
    const { directory, build, script } = await project({
      ...(await sampleFigures()),
      'src/content/articles/approved.md': rename(approved, 'approved'),
      'src/content/articles/pending.md': rename(pending, 'pending'),
      'src/content/articles/unpublished.md': rename(await fixture('hidden-approved-unpublished'), 'unpublished'),
      'src/content/articles/archived.md': rename(await fixture('hidden-archived'), 'archived'),
      'src/content/articles/draft.md': rename(await fixture('hidden-draft'), 'draft'),
    });

    const result = await build();
    expect(result.output).toContain('共 5 篇文章，本次輸出 1 篇');
    expect(result.code).toBe(0);

    const dist = path.join(directory, 'dist');
    expect(await readdir(path.join(dist, 'articles'))).toEqual(['approved', 'index.html']);
    expect(await readdir(path.join(dist, 'qr'))).toEqual(['approved.png']);
    const content = await readAll(dist);
    expect(content).not.toContain('UNAPPROVED-SENTINEL');
    expect(content).not.toMatch(/\/(?:pending|unpublished|archived|draft)\//);

    // 首頁只有已核准文章的症狀。未核准的文章不計入篇數，所以每個症狀都只有一篇，不會產生症狀頁
    const home = await readFile(path.join(dist, 'index.html'), 'utf8');
    const symptoms = [...home.matchAll(/<a class="symptom" href="([^"]+)"[^>]*>([^<]+)</g)];
    expect(symptoms.map(([, href, label]) => [label?.trim(), href])).toEqual([
      ['發燒', '/pediatric-emergency-education/articles/approved/'],
      ['起疹子', '/pediatric-emergency-education/articles/approved/'],
    ]);
    expect(existsSync(path.join(dist, 'symptoms'))).toBe(false);

    // 一頁單張：只有已公開的文章才有，標準網址是完整文章，而且不會被搜尋引擎收錄
    const files = await readdir(dist, { recursive: true });
    expect(files.filter((file) => file.includes('handout') && file.endsWith('.html'))).toEqual([
      path.join('articles', 'approved', 'handout', 'index.html'),
    ]);
    const handout = await readFile(path.join(dist, 'articles/approved/handout/index.html'), 'utf8');
    expect(handout).toMatch(/rel="canonical" href="https:[^"]+\/articles\/approved\/"/);
    expect(handout).toContain('<meta name="robots" content="noindex">');
    expect(await readFile(path.join(dist, 'sitemap.xml'), 'utf8')).not.toMatch(/handout|qr-sheet/);

    // 建置雖然會排除，但待審稿的原始檔仍不應該放在公開資料夾，檢查指令必須抓出來
    const check = await script('check-content');
    expect(check.code).toBe(1);
    expect(check.output).toContain('pending.md');
    expect(check.output).toContain('draft.md');
  });

  test('狀態自相矛盾時，建置必須失敗，而且不留下任何頁面', async () => {
    const [approved, pending] = await Promise.all([fixture('sample-approved'), fixture('hidden-pending')]);
    const { directory, build } = await project({
      ...(await sampleFigures()),
      'src/content/articles/forced.md': rename(pending, 'forced', { published: 'true' }),
      'src/content/articles/no-reviewer.md': rename(approved, 'no-reviewer', { reviewer: 'null' }),
      'src/content/articles/stale.md': rename(approved, 'stale', { updatedAt: '2026-02-01' }),
      'src/content/articles/real-name.md': rename(approved, 'real-name', { author: '某個真實姓名' }),
      'src/content/articles/unverified.md': rename(
        approved.replace('verified: true', 'verified: false'),
        'unverified',
      ),
      'src/content/articles/wrong-name.md': rename(approved, 'different-slug'),
    });

    const { code, output } = await build();
    expect(code).not.toBe(0);
    for (const file of ['forced', 'no-reviewer', 'stale', 'real-name', 'unverified', 'wrong-name']) {
      expect(output).toContain(`${file}.md`);
    }
    expect(output).not.toContain('找不到插圖');
    expect(output).not.toContain('某個真實姓名');
    expect(existsSync(path.join(directory, 'dist/index.html'))).toBe(false);
  });

  test('核准流程：文字不符不會核准，核准後才會公開，修改時舊版仍然在線上', async () => {
    const pending = (await fixture('hidden-pending')).replaceAll('UNAPPROVED-SENTINEL', '');
    const draft = 'private/articles/flow.md';
    const online = 'src/content/articles/flow.md';
    const { directory, build, script } = await project({ [draft]: rename(pending, 'flow') });
    const read = (file: string) => readFile(path.join(directory, file), 'utf8');

    const before = await build();
    expect(before.output).toContain('本次輸出 0 篇');
    expect(existsSync(path.join(directory, 'dist/articles/flow'))).toBe(false);
    expect(await read('dist/index.html')).not.toContain('您現在擔心什麼？');
    expect(await read('dist/qr-sheet/index.html')).toContain('第一批疾病文章正在由醫師審閱中');

    for (const answer of ['', '同意\n', `${approvalStatement('隱藏待審稿', '9.9.9')}\n`]) {
      expect((await script('article', ['approve', 'flow'], answer)).code).toBe(1);
      expect(await read(draft)).toContain('reviewStatus: pending_review');
      expect(existsSync(path.join(directory, online))).toBe(false);
    }

    const approved = await script(
      'article',
      ['approve', 'flow'],
      `${approvalStatement('隱藏待審稿', '1.0.0')}\n`,
    );
    expect(approved.code).toBe(0);
    expect(existsSync(path.join(directory, draft))).toBe(false);
    expect(await read(online)).toMatch(/reviewStatus: approved\nreviewedAt: 20\d\d-\d\d-\d\d\nreviewer: Erich醫師\npublished: true/);

    const after = await build();
    expect(after.output).toContain('本次輸出 1 篇');
    expect(existsSync(path.join(directory, 'dist/articles/flow/index.html'))).toBe(true);
    expect(await read('dist/index.html')).toContain('您現在擔心什麼？');

    expect((await script('article', ['revise', 'flow'])).code).toBe(0);
    expect(await read(draft)).toMatch(/version: 1\.1\.0\nreviewStatus: pending_review\nreviewedAt: null/);
    expect(await read(online)).toContain('version: 1.0.0');
  });

  test('插圖和文章一起核准、公開與修改，還沒核准的插圖不會公開', async () => {
    const svg = (color: string) =>
      `<${'svg'} viewBox="0 0 10 10"><path id="line" d="M0 0H9" stroke="${color}"/></svg>\n`;
    const image = `${'!'}[插圖的替代文字](figure:flow-figure "插圖的圖說")`;
    const pending = (await fixture('hidden-pending'))
      .replaceAll('UNAPPROVED-SENTINEL', '')
      .replace(/(## 為什麼會出現這些症狀？\n\n)/, `$1${image}\n\n`);
    expect(pending).toContain('figure:flow-figure');

    const draft = 'private/articles/flow.md';
    const draftFigure = 'private/figures/flow-figure.svg';
    const figure = 'src/content/figures/flow-figure.svg';
    const { directory, build, script } = await project({
      [draft]: rename(pending, 'flow'),
      [draftFigure]: svg('red'),
    });
    const at = (file: string) => path.join(directory, file);
    const statement = (version: string) => `${approvalStatement('隱藏待審稿', version)}\n`;

    expect((await script('article', ['approve', 'flow'], '同意\n')).code).toBe(1);
    expect(existsSync(at(figure))).toBe(false);

    const approved = await script('article', ['approve', 'flow'], statement('1.0.0'));
    expect(approved.output).toContain('插圖：1 張（flow-figure）');
    expect(approved.code).toBe(0);
    expect(existsSync(at(draftFigure))).toBe(false);
    expect(await readFile(at(figure), 'utf8')).toBe(svg('red'));

    expect((await build()).code).toBe(0);
    const html = await readFile(at('dist/articles/flow/index.html'), 'utf8');
    expect(html).toContain('data-figure="flow-figure"');
    expect(html).toContain('id="figure-1-line"');
    expect(html).toContain('插圖的圖說');
    expect((await readdir(at('dist'), { recursive: true })).join()).not.toContain('flow-figure');

    // 修改時複製一份草稿，公開中的插圖不變；重新核准之後才會換成新的圖
    expect((await script('article', ['revise', 'flow'])).code).toBe(0);
    await writeFile(at(draftFigure), svg('blue'));
    expect(await readFile(at(figure), 'utf8')).toBe(svg('red'));
    expect((await script('article', ['approve', 'flow'], statement('1.1.0'))).code).toBe(0);
    expect(await readFile(at(figure), 'utf8')).toBe(svg('blue'));

    // 公開資料夾混入沒有文章使用的插圖時，不可以發布
    await writeFile(at('src/content/figures/unused.svg'), svg('red'));
    const blocked = await build();
    expect(blocked.code).not.toBe(0);
    expect(blocked.output).toContain('unused.svg');
  });

  test('閱讀筆記：核准前完全不存在，核准後只出現在自己的頁面、首頁、頁尾與 Sitemap', async () => {
    const pending = (await noteFixture('hidden-note')).replaceAll('UNAPPROVED-SENTINEL', '');
    const draft = 'private/notes/flow.md';
    const online = 'src/content/notes/flow.md';
    const { directory, build, script } = await project({
      [draft]: rename(pending, 'flow'),
      // 公開資料夾混入待審稿時也不會輸出
      'src/content/notes/leaked.md': rename(await noteFixture('hidden-note'), 'leaked'),
    });
    const dist = path.join(directory, 'dist');

    expect((await build()).output).toContain('共 1 篇閱讀筆記，本次輸出 0 篇');
    expect(existsSync(path.join(dist, 'notes'))).toBe(false);
    expect(await readAll(dist)).not.toMatch(/閱讀筆記|隱藏筆記|UNAPPROVED-SENTINEL/);
    const check = await script('check-content');
    expect(check.code).toBe(1);
    expect(check.output).toContain('src/content/notes/leaked.md');

    await rm(path.join(directory, 'src/content/notes/leaked.md'));
    expect((await script('article', ['--note', 'approve', 'flow'], '同意\n')).code).toBe(1);
    expect(existsSync(path.join(directory, online))).toBe(false);
    const statement = `${approvalStatement('隱藏筆記', '1.0.0')}\n`;
    const approved = await script('article', ['--note', 'approve', 'flow'], statement);
    expect(approved.output).toContain('書籍：《另一本不存在的書》');
    expect(approved.code).toBe(0);
    expect(existsSync(path.join(directory, draft))).toBe(false);

    expect((await build()).output).toContain('共 1 篇閱讀筆記，本次輸出 1 篇');
    const files = (await readdir(dist, { recursive: true })).filter((file) => /\.(?:html|xml|json)$/.test(file));
    const mentioning: string[] = [];
    for (const file of files) {
      if ((await readFile(path.join(dist, file), 'utf8')).includes('/notes/flow/')) mentioning.push(file);
    }
    expect(mentioning.sort()).toEqual(['index.html', 'notes/flow/index.html', 'notes/index.html', 'sitemap.xml']);
    expect(await readFile(path.join(dist, 'about/index.html'), 'utf8')).toContain('/notes/"');

    // 修改時舊版仍然在線上
    expect((await script('article', ['--note', 'revise', 'flow'])).code).toBe(0);
    expect(await readFile(path.join(directory, draft), 'utf8')).toMatch(/version: 1\.1\.0\nreviewStatus: pending_review/);
    expect(await readFile(path.join(directory, online), 'utf8')).toContain('version: 1.0.0');
  });
});
