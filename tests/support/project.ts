import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const copied = [
  'astro.config.mjs',
  'package.json',
  'public',
  'scripts',
  'src',
  'templates',
  'tests/fixtures',
  'tsconfig.json',
];

/** 複製一份專案到暫存資料夾，讓測試可以任意放入文章並真正執行建置，不影響原本的檔案 */
export async function createProject(articles: Record<string, string>) {
  const directory = await mkdtemp(path.join(tmpdir(), 'site-'));
  for (const item of copied) {
    await cp(path.join(root, item), path.join(directory, item), { recursive: true });
  }

  // 逐一連結套件而不是整個 node_modules，Astro 的快取才不會與其他建置互相干擾
  const modules = path.join(directory, 'node_modules');
  await mkdir(modules);
  for (const name of await readdir(path.join(root, 'node_modules'))) {
    if (!name.startsWith('.')) {
      await symlink(path.join(root, 'node_modules', name), path.join(modules, name));
    }
  }

  for (const folder of ['articles', 'figures', 'notes']) {
    await rm(path.join(directory, 'src/content', folder), { recursive: true, force: true });
  }
  for (const [file, content] of Object.entries(articles)) {
    const target = path.join(directory, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }

  // 只傳入必要的環境變數。Vitest 自己的 BASE_URL 等變數會改變網站路徑，不能帶進建置。
  const { PATH, HOME } = process.env;
  const run = (args: string[], { input = '', env = {} as Record<string, string> } = {}) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      const child = execFile(
        process.execPath,
        args,
        { cwd: directory, env: { PATH, HOME, ...env } },
        (error, stdout, stderr) =>
          resolve({ code: error ? Number(error.code ?? 1) : 0, output: stdout + stderr }),
      );
      child.stdin?.end(input);
    });

  return {
    directory,
    build: (mode = 'production') =>
      run(['node_modules/astro/bin/astro.mjs', 'build', '--force'], { env: { CONTENT_MODE: mode } }),
    script: (name: string, args: string[] = [], input = '') => run([`scripts/${name}.ts`, ...args], { input }),
    remove: () => rm(directory, { recursive: true, force: true }),
  };
}
