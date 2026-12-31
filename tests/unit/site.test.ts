import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import { describe, expect, test } from 'vitest';
import { contentModes, resolveContentMode } from '../../src/config/content-mode.ts';
import { resolveDeployment } from '../../src/config/deployment.ts';
import { formatDate, formatShortDate, readingMinutes, toTimestamp } from '../../src/lib/format.ts';
import { createQrPng } from '../../src/lib/qr.ts';

describe('部署位置', () => {
  test.each([
    ['預設值', {}, 'https://erich0793.github.io', '/pediatric-emergency-education'],
    ['依 repository 名稱', { GITHUB_REPOSITORY: 'Owner/new-name' }, 'https://owner.github.io', '/new-name'],
    ['個人首頁 repository', { GITHUB_REPOSITORY: 'owner/owner.github.io' }, 'https://owner.github.io', '/'],
    ['自訂網域', { SITE_URL: 'https://example.com', GITHUB_REPOSITORY: 'a/b' }, 'https://example.com', '/'],
    ['自訂網域與路徑', { SITE_URL: 'https://example.com/', BASE_PATH: '/kids/' }, 'https://example.com', '/kids'],
    ['未設定的變數是空字串', { SITE_URL: '', BASE_PATH: '', GITHUB_REPOSITORY: 'a/b' }, 'https://a.github.io', '/b'],
  ])('%s', (_, env, site, base) => {
    expect(resolveDeployment(env)).toEqual({ site, base });
  });

  test.each(['http://example.com', 'https://example.com/path'])('拒絕不正確的網址：%s', (SITE_URL) => {
    expect(() => resolveDeployment({ SITE_URL })).toThrow('SITE_URL');
  });
});

describe('內容模式', () => {
  test('預設是正式網站，只讀公開資料夾', () => {
    expect(resolveContentMode({})).toBe('production');
    expect(contentModes.production.sources).toEqual(['src/content/articles']);
  });

  test('只有審稿預覽會顯示未核准的文章，而且不能在 GitHub Actions 執行', () => {
    const showing = Object.entries(contentModes).filter(([, mode]) => mode.showUnapproved);
    expect(showing.map(([name]) => name)).toEqual(['review']);
    expect(() => resolveContentMode({ CONTENT_MODE: 'review', GITHUB_ACTIONS: 'true' })).toThrow();
  });

  test('拒絕拼錯的模式', () => {
    expect(() => resolveContentMode({ CONTENT_MODE: 'prodution' })).toThrow('CONTENT_MODE');
  });
});

describe('QR code', () => {
  test.each([
    'https://erich0793.github.io/pediatric-emergency-education/articles/croup/',
    `https://example.com/articles/${'very-long-address-'.repeat(6)}end/`,
  ])('掃描結果等於原本的網址：%s', async (url) => {
    const { data, width, height } = PNG.sync.read(await createQrPng(url));
    expect(jsQR(new Uint8ClampedArray(data), width, height)?.data).toBe(url);
    expect(width).toBeGreaterThanOrEqual(600); // 列印 5 公分時仍有 300 dpi
  });
});

describe('日期與閱讀時間', () => {
  test('日期格式', () => {
    expect(formatDate('2026-01-02')).toBe('2026 年 1 月 2 日');
    expect(formatShortDate('2026-01-02')).toBe('2026/01/02');
    expect(toTimestamp('2026-01-02')).toBe('2026-01-02T00:00:00+08:00');
  });

  test('閱讀時間至少 1 分鐘，並以中文字數估算', () => {
    expect(readingMinutes('短文')).toBe(1);
    expect(readingMinutes('字'.repeat(1200))).toBe(3);
  });
});

describe('色彩對比（WCAG 2.2 AA）', () => {
  const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
  const colors = Object.fromEntries(
    [...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]),
  );

  const luminance = (hex: string) => {
    const [red, green, blue] = [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  };
  const contrast = (first: string, second: string) => {
    const [light, dark] = [luminance(colors[first]!), luminance(colors[second]!)].sort((a, b) => b - a);
    return (light! + 0.05) / (dark! + 0.05);
  };

  test.each([
    ['ink', 'paper'],
    ['ink', 'surface'],
    ['ink', 'teal-soft'],
    ['ink', 'amber-soft'],
    ['ink', 'red-soft'],
    ['ink', 'marker'],
    ['ink-soft', 'paper'],
    ['ink-soft', 'surface'],
    ['heading', 'paper'],
    ['heading', 'marker'],
    ['teal', 'paper'],
    ['teal', 'surface'],
    ['teal', 'teal-soft'],
    ['teal', 'amber-soft'],
    ['teal', 'red-soft'],
    ['teal-strong', 'surface'],
    ['teal-strong', 'paper'],
    ['surface', 'teal'],
    ['amber-ink', 'amber-soft'],
    ['red-ink', 'red-soft'],
    ['orange-ink', 'orange-soft'],
    ['surface', 'red-ink'],
  ])('文字 %s 在 %s 上至少 4.5:1', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  test.each([
    ['line-strong', 'surface'],
    ['teal', 'paper'],
    ['red-line', 'red-soft'],
    ['red-line', 'surface'],
    ['orange-line', 'surface'],
    ['amber-strong', 'surface'],
  ])('邊框 %s 在 %s 上至少 3:1', (line, background) => {
    expect(contrast(line, background)).toBeGreaterThanOrEqual(3);
  });
});
