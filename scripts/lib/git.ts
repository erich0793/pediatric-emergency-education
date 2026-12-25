import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '../..');

export function git(...args: string[]): string {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

export function lines(text: string): string[] {
  return text.split('\n').filter(Boolean);
}

function exists(ref: string): boolean {
  try {
    git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

/** 用來比較「這次改了什麼」的基準版本；找不到時回傳 null（例如第一次提交）。 */
export function baseRef(): string | null {
  return [process.env.BASE_REF, 'origin/main'].find((ref) => ref && exists(ref)) ?? null;
}
