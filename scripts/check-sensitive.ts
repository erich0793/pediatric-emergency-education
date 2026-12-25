/**
 * 檢查公開內容有沒有個人資訊、醫療機構名稱或未核准的草稿。
 *
 * 用法：npm run check:sensitive
 *
 * 檢查範圍：所有會進入 repository 的檔案、建置結果 dist，以及尚未合併的 commit。
 *
 * 真實姓名、任職醫院等「不能公開的字詞」不可以寫在這裡，因為這個檔案本身是公開的。
 * 請放在 private/sensitive-terms.txt（每行一個，不會上傳），或 GitHub 的 secret SENSITIVE_TERMS。
 * 找到時只會顯示「第幾個字詞」，不會印出內容。
 */
import { existsSync } from 'node:fs';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { baseRef, git, lines, root } from './lib/git.ts';
import { report } from './lib/report.ts';

const patterns: { name: string; pattern: RegExp }[] = [
  { name: '電子郵件', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { name: '行動電話', pattern: /(?<!\d)09\d{2}[- ]?\d{3}[- ]?\d{3}(?!\d)/g },
  { name: '市內電話', pattern: /(?<![\d.])\(?0[2-8]\)?[- ]\d{3,4}[- ]?\d{4}(?!\d)/g },
  { name: '身分證字號', pattern: /(?<![A-Za-z0-9])[A-Z][1289]\d{8}(?![A-Za-z0-9])/g },
  { name: '金鑰', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9_-]{20,}/g },
];

/** 不屬於個人的電子郵件：自動化工具使用的位址，以及套件版本寫法（例如 name@1.2.3） */
const allowedEmail = /@(?:users\.noreply\.github\.com|anthropic\.com|example\.(?:com|org))$|@[\d.]+$/;

/**
 * 醫療機構名稱：抓出「○○醫院」「○○診所」等寫法，只放行一般用語。
 * 採用放行清單，才不會有遺漏，也不必在公開檔案列出任何一家的名稱。
 */
const institution = /([\p{Script=Han}]{0,4})(?:醫院|醫學中心|診所|附醫|院區)/gu;
const genericInstitution =
  /(?:^|皇家兒童|公立|私立|教學|任何|其他|不同|附近|就近|離開|任職|[到去往的]大|[一這那哪各每][家間]|[到在回往去來送各每某的是或與由從及])$/u;

export function findSensitive(text: string, privateTerms: string[] = []): string[] {
  const problems: string[] = [];
  text.split('\n').forEach((line, index) => {
    const at = `第 ${index + 1} 行`;
    for (const { name, pattern } of patterns) {
      for (const [match] of line.matchAll(pattern)) {
        if (name === '電子郵件' && allowedEmail.test(match)) continue;
        problems.push(`${at}有${name}`);
      }
    }
    for (const [match, before] of line.matchAll(institution)) {
      if (!genericInstitution.test(before ?? '')) problems.push(`${at}可能有醫療機構名稱「${match}」`);
    }
    const lowerCase = line.toLowerCase();
    privateTerms.forEach((term, order) => {
      if (lowerCase.includes(term.toLowerCase())) problems.push(`${at}有不能公開的字詞（第 ${order + 1} 個）`);
    });
  });
  return problems;
}

async function readPrivateTerms(): Promise<string[]> {
  const file = path.join(root, 'private/sensitive-terms.txt');
  const local = existsSync(file) ? await readFile(file, 'utf8') : '';
  return lines(`${local}\n${process.env.SENSITIVE_TERMS ?? ''}`)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2 && !term.startsWith('#'));
}

const binary = /\.(?:png|jpe?g|webp|gif|ico|pdf|woff2?)$/i;

async function checkFiles(terms: string[]): Promise<string[]> {
  const tracked = lines(git('ls-files', '--cached', '--others', '--exclude-standard'));
  const dist = existsSync(path.join(root, 'dist'))
    ? (await readdir(path.join(root, 'dist'), { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    : [];

  const problems = tracked
    .filter((file) => /^(?:private|dist-review)(?:\/|$)/.test(file) || /(?:^|\/)\.env/.test(file))
    .map((file) => `${file}：這個檔案不可以放進公開的 repository`);

  for (const file of [...tracked, ...dist]) {
    // package-lock.json 只有套件名稱與雜湊值，隨機字元會造成誤判
    if (file === 'package-lock.json') continue;
    problems.push(...findSensitive(`${file}\n${await readText(file)}`, terms).map((problem) => `${file}：${relocate(problem)}`));
  }
  return problems;
}

/** 圖片、捷徑與已刪除的檔案只檢查檔名 */
async function readText(file: string): Promise<string> {
  const target = path.join(root, file);
  const isFile = (await lstat(target).catch(() => null))?.isFile();
  return isFile && !binary.test(file) ? readFile(target, 'utf8') : '';
}

/** 第一行是檔名，其餘行號要減一 */
function relocate(problem: string): string {
  return problem.replace(/^第 (\d+) 行/, (_, line) =>
    line === '1' ? '檔名' : `第 ${Number(line) - 1} 行`,
  );
}

/** 尚未合併的 commit 必須使用不含個人資訊的 noreply 信箱 */
function checkCommits(terms: string[]): string[] {
  const base = baseRef();
  const range = base ? `${base}..HEAD` : 'HEAD';
  const log = git('log', '--format=%h%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e', range);
  return log
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .flatMap((entry) => {
      const [hash, author, authorEmail, committer, committerEmail, message] = entry.split('\x1f');
      const problems = [authorEmail, committerEmail].some((email) => !isNoreply(email ?? ''))
        ? ['作者或提交者使用了個人電子郵件，處理方式見 docs/deploy-github-pages.md 的「保護電子郵件」']
        : [];
      problems.push(...findSensitive([author, committer, message].join('\n'), terms));
      return problems.map((problem) => `commit ${hash}：${problem}`);
    });
}

function isNoreply(email: string): boolean {
  return /^(?:[\w+.[\]-]+@users\.noreply\.github\.com|noreply@(?:github|anthropic)\.com)$/.test(email);
}

if (import.meta.main) {
  const terms = await readPrivateTerms();
  report(
    '敏感資訊檢查',
    [...(await checkFiles(terms)), ...checkCommits(terms)],
    terms.length > 0
      ? `全部通過（另外比對了 ${terms.length} 個不能公開的字詞）`
      : '全部通過（尚未設定不能公開的字詞，請見 docs/site-settings.md）',
  );
}
