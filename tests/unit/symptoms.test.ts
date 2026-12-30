import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MAX_SYMPTOMS, symptomIds, symptoms, type SymptomId } from '../../src/config/symptoms.ts';
import { groupBySymptom } from '../../src/lib/articles/symptoms.ts';

const article = (slug: string, ...ids: SymptomId[]) => ({ data: { slug, symptoms: ids } });
const summary = (articles: ReturnType<typeof article>[]) =>
  groupBySymptom(articles).map(({ symptom, route, articles }) => [
    symptom.id,
    route,
    articles.map(({ data }) => data.slug),
  ]);

test('代號不重複，而且可以直接當成網址', () => {
  expect(new Set(symptomIds).size).toBe(symptoms.length);
  expect(new Set(symptoms.map(({ label }) => label)).size).toBe(symptoms.length);
  for (const id of symptomIds) expect(id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
});

test('沒有文章，或文章都沒有填症狀時，不會有任何入口', () => {
  expect(summary([])).toEqual([]);
  expect(summary([article('a')])).toEqual([]);
});

test('只有一篇時直接連到文章，兩篇以上才有症狀頁', () => {
  expect(summary([article('a', 'fever', 'rash'), article('b', 'fever')])).toEqual([
    ['fever', '/symptoms/fever/', ['a', 'b']],
    ['rash', '/articles/a/', ['a']],
  ]);
});

test('入口依設定檔的順序排列，與文章的順序無關', () => {
  expect(summary([article('a', 'pee'), article('b', 'cough'), article('c', 'fever')]).map(([id]) => id)).toEqual([
    'fever',
    'cough',
    'pee',
  ]);
});

test('把這個症狀排在前面的文章先出現，順位相同時維持原本的順序', () => {
  const articles = [article('a', 'rash', 'fever'), article('b', 'fever'), article('c', 'fever', 'rash')];
  expect(summary(articles)[0]).toEqual(['fever', '/symptoms/fever/', ['b', 'c', 'a']]);
  expect(articles.map(({ data }) => data.slug)).toEqual(['a', 'b', 'c']); // 不會改到傳入的資料
});

test('撰寫指南的上限與程式相同', () => {
  const guide = readFileSync(new URL('../../CONTENT_GUIDE.md', import.meta.url), 'utf8');
  expect(guide).toContain(`最多填 ${MAX_SYMPTOMS} 個`);
});
