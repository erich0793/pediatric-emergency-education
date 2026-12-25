import { describe, expect, test } from 'vitest';
import { findSensitive } from '../../scripts/check-sensitive.ts';

// 範例刻意拆成兩段再組合，否則這個檔案本身就會被敏感資訊檢查擋下。
const join = (...parts: string[]) => parts.join('');

describe('敏感資訊', () => {
  test.each([
    ['電子郵件', join('someone', '@', 'mail.example.net')],
    ['行動電話', join('0912', '-345-678')],
    ['市內電話', join('(02)', ' 2345-6789')],
    ['身分證字號', join('A1', '23456789')],
    ['金鑰', join('ghp_', 'a'.repeat(36))],
  ])('抓出%s', (name, text) => {
    expect(findSensitive(`前文 ${text} 後文`)).toEqual([`第 1 行有${name}`]);
  });

  test.each([
    ['範例綜合', '醫院'],
    ['範例兒童', '醫院'],
    ['範例大', '醫院'],
    ['在範例紀念', '醫院工作'],
    ['範例', '診所'],
    ['範例大學', '附醫'],
  ])('抓出醫療機構名稱：%s＋%s', (name, suffix) => {
    expect(findSensitive(name + suffix)).toHaveLength(1);
  });

  test.each([
    '什麼時候需要再回到醫院',
    '本站不是醫院或任何醫療機構的官方網站',
    '需要時轉往大醫院',
    '澳洲墨爾本皇家兒童醫院',
    'noreply@anthropic.com',
    'astro@7.5.2',
    '10.1542/peds.2010-3852',
    '2026-12-25',
  ])('不誤判：%s', (text) => {
    expect(findSensitive(text)).toEqual([]);
  });

  test('比對私人字詞時不分大小寫，而且不會印出內容', () => {
    const problems = findSensitive('第一行\nABC Hidden Name', ['其他', 'hidden name']);
    expect(problems).toEqual(['第 2 行有不能公開的字詞（第 2 個）']);
  });
});
