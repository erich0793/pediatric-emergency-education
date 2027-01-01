import type { Blockquote, Heading, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import {
  DANGER_SECTION_ID,
  FAQ_SECTION_ID,
  generatedSections,
  guideRules,
  identifySections,
  writtenSections,
  type ArticleKind,
  type ArticleSection,
} from '../../config/article-sections.ts';
import { calloutTypes, findCalloutMarker, isCalloutType } from '../markdown/callouts.ts';
import { findMalformedCitations, splitCitations } from '../markdown/citations.ts';
import { findFigureProblems, readFigure } from '../markdown/figures.ts';
import { parseMarkdown } from '../markdown/parse.ts';
import type { Note } from '../notes/schema.ts';
import type { Article } from './schema.ts';

/**
 * 醫療安全用語檢查：不允許絕對化的保證或診斷語句。
 * 這只能攔下常見寫法，不能取代醫師逐字審閱。
 */
const absoluteClaims: { pattern: RegExp; reason: string }[] = [
  { pattern: /一定(?:不用|不需要|不必)(?:去)?(?:看醫[師生]|就醫|擔心|檢查)/, reason: '保證不需就醫' },
  { pattern: /絕對(?:不會|不可能|安全|沒有|沒問題)/, reason: '絕對化的保證' },
  { pattern: /(?:百分之百|100\s*%|保證)(?:會|不會|安全|有效|痊癒|好)/, reason: '絕對化的保證' },
  { pattern: /(?:完全|毫)(?:沒有|無|不會有)(?:任何)?(?:危險|風險|副作用)/, reason: '絕對化的保證' },
  { pattern: /只要(?:有|出現)[^，。；\n]{1,20}就(?:一定)?是/, reason: '以單一症狀斷定診斷' },
  { pattern: /不(?:需要?|用|必)(?:做)?(?:任何)?檢查就(?:能|可以?)(?:確定)?(?:診斷|確診)/, reason: '宣稱免檢查即可確診' },
];

/** 沒有說明期限與地點的就醫說法，見 CONTENT_GUIDE.md「就醫的急迫程度」 */
const vagueUrgency = /(?:[儘盡][快早]|立即|立刻|馬上|趕快|提早)(?:就醫|就診|回診|看醫[師生])/g;

/** 檢查文章內文，回傳問題清單；空陣列代表通過。 */
export function findBodyProblems(
  body: string,
  article: Pick<Article, 'kind' | 'references' | 'keyPoints' | 'summary' | 'scopeNote'>,
): string[] {
  const tree = parseMarkdown(body);
  const text = [body, article.summary, article.scopeNote, ...article.keyPoints].join('\n');
  return [
    ...checkHeadings(tree, article.kind),
    ...checkLeftoverSyntax(tree),
    ...checkCitations(tree, article),
    ...checkCallouts(tree),
    ...findFigureProblems(tree),
    ...checkQuestions(tree),
    ...checkDangerSection(tree),
    ...checkAbsoluteClaims(text),
    ...checkUrgency(text),
  ];
}

/**
 * 檢查閱讀筆記的內文。段落可以自由安排，但引用格式、絕對語句與就醫說法的規則和文章相同。
 *
 * 不可以放圖片：書籍封面與內頁插圖都受著作權保護。
 */
export function findNoteProblems(
  body: string,
  note: Pick<Note, 'references' | 'summary'>,
): string[] {
  const tree = parseMarkdown(body);
  const text = `${body}\n${note.summary}`;
  const problems: string[] = [];
  if (tree.children.length === 0) problems.push('筆記沒有內容');
  visit(tree, ['image', 'imageReference'], () => {
    problems.push('閱讀筆記不可以放圖片，書籍封面與內頁插圖都受著作權保護');
  });
  return [
    ...problems,
    ...checkHeadingUse(tree),
    ...checkLeftoverSyntax(tree),
    ...checkCitations(tree, note),
    ...checkCallouts(tree),
    ...checkAbsoluteClaims(text),
    ...checkUrgency(text),
  ];
}

const headingOf = (id: string) => writtenSections.find((section) => section.id === id)!.heading;

function checkHeadings(tree: Root, kind: ArticleKind): string[] {
  const actual = sections(tree).map(({ title }) => title);
  return [
    ...checkHeadingUse(tree),
    ...(kind === 'guide' ? checkGuideHeadings(actual) : checkDiseaseHeadings(actual)),
  ];
}

/** 文章與閱讀筆記共用：沒有一級標題，每個大標題底下都有內容 */
function checkHeadingUse(tree: Root): string[] {
  const problems: string[] = [];
  if (tree.children.some((node) => node.type === 'heading' && node.depth === 1)) {
    problems.push('內文不可使用一級標題（# ），文章標題會自動由 title 產生');
  }
  for (const { title, content } of sections(tree)) {
    if (content.length === 0) problems.push(`「${title}」沒有內容`);
  }
  return problems;
}

/** 疾病文章：標題文字與順序必須與模板完全相同 */
function checkDiseaseHeadings(actual: string[]): string[] {
  const problems: string[] = [];
  const expected = writtenSections.map((section) => section.heading);
  const missing = expected.filter((title) => !actual.includes(title));
  const unknown = actual.filter((title) => !(expected as string[]).includes(title));

  if (missing.length > 0) problems.push(`缺少大標題：${missing.join('、')}`);
  if (unknown.length > 0) problems.push(`出現未定義的大標題：${unknown.join('、')}`);
  if (missing.length === 0 && unknown.length === 0 && actual.join() !== expected.join()) {
    problems.push(`大標題的順序或數量不正確，應為：${expected.join(' → ')}`);
  }
  return problems;
}

/** 指引類文章：標題可以自訂，但最後一定要說明何時就醫，常見問題也要使用固定標題才檢查得到 */
function checkGuideHeadings(actual: string[]): string[] {
  const { minSections, maxSections } = guideRules;
  const problems: string[] = [];
  const danger = headingOf(DANGER_SECTION_ID);
  const faq = headingOf(FAQ_SECTION_ID);

  if (actual.length < minSections || actual.length > maxSections) {
    problems.push(
      `指引類文章的大標題必須是 ${minSections} 到 ${maxSections} 個，目前有 ${actual.length} 個`,
    );
  }
  if (actual.at(-1) !== danger) problems.push(`指引類文章的最後一個大標題必須是「${danger}」`);

  const repeated = actual.filter((title, index) => actual.indexOf(title) !== index);
  if (repeated.length > 0) problems.push(`大標題重複：${[...new Set(repeated)].join('、')}`);

  const similar = actual.filter((title) => title !== faq && /常見問題|問與答|Q\s*&\s*A|FAQ/i.test(title));
  if (similar.length > 0) {
    problems.push(`常見問題的大標題必須寫成「${faq}」，目前是：${similar.join('、')}`);
  }
  return problems;
}

/** 沒有成功轉換的粗體符號會直接顯示在網頁上 */
function checkLeftoverSyntax(tree: Root): string[] {
  const problems: string[] = [];
  visit(tree, 'text', (node) => {
    if (node.value.includes('**')) {
      problems.push(`粗體符號 ** 沒有成對或位置不正確：「${node.value.slice(0, 30)}」`);
    }
  });
  return problems;
}

function checkCitations(tree: Root, article: Pick<Article | Note, 'references'>): string[] {
  const problems: string[] = [];
  const known = new Set(article.references.map((reference) => reference.id));
  const cited = citedIds(tree);

  visit(tree, 'text', (node) => {
    for (const malformed of findMalformedCitations(node.value)) {
      problems.push(`引用格式不正確：${malformed}，應寫成 [@參考資料id]`);
    }
  });
  for (const id of cited) {
    if (!known.has(id)) problems.push(`內文引用了不存在的參考資料：[@${id}]`);
  }
  for (const id of known) {
    if (!cited.has(id)) problems.push(`參考資料「${id}」沒有在內文中被引用`);
  }
  return problems;
}

function checkCallouts(tree: Root): string[] {
  const problems: string[] = [];
  visit(tree, 'blockquote', (node: Blockquote) => {
    const marker = findCalloutMarker(node);
    if (!marker) return;
    if (!isCalloutType(marker.name)) {
      problems.push(
        `不支援的提醒區塊 [!${marker.name}]，請使用 ${Object.keys(calloutTypes).join('、')}`,
      );
    }
    if (marker.name === 'CAUTION' && citedIds(node).size === 0) {
      problems.push('危險警訊區塊 [!CAUTION] 至少需要一筆引用，說明警訊的來源');
    }
  });
  return problems;
}

/** 每個 FAQ 都要先給簡短結論（粗體開頭），再解釋。 */
function checkQuestions(tree: Root): string[] {
  const faq = sections(tree).find((section) => section.id === FAQ_SECTION_ID);
  if (!faq) return [];

  const problems: string[] = [];
  const questions = faq.content.filter(
    (node): node is Heading => node.type === 'heading' && node.depth === 3,
  );
  if (questions.length === 0) problems.push('「家長常見問題」至少需要一個問題（### 問題）');

  for (const question of questions) {
    const answer = faq.content[faq.content.indexOf(question) + 1];
    const startsWithConclusion =
      answer?.type === 'paragraph' && answer.children[0]?.type === 'strong';
    if (!startsWithConclusion) {
      problems.push(`FAQ「${headingText(question)}」的第一段必須先用粗體寫出簡短結論`);
    }
  }
  return problems;
}

function checkDangerSection(tree: Root): string[] {
  const section = sections(tree).find((item) => item.id === DANGER_SECTION_ID);
  if (!section) return [];
  const hasCaution = section.content.some(
    (node) => node.type === 'blockquote' && findCalloutMarker(node)?.name === 'CAUTION',
  );
  return hasCaution ? [] : [`「${section.title}」必須包含危險警訊區塊 [!CAUTION]`];
}

function checkAbsoluteClaims(text: string): string[] {
  return absoluteClaims.flatMap(({ pattern, reason }) => {
    const match = pattern.exec(text);
    return match ? [`避免絕對語句（${reason}）：「${match[0]}」`] : [];
  });
}

function checkUrgency(text: string): string[] {
  const headings = writtenSections.map((section) => section.heading);
  const content = headings.reduce((rest, heading) => rest.replaceAll(heading, ''), text);
  const found = new Set(content.match(vagueUrgency));
  return found.size > 0
    ? [
        `就醫的急迫程度不明確：「${[...found].join('」「')}」，` +
          '請改用「撥打 119」「立即前往急診」或「當天就醫」',
      ]
    : [];
}

/** 取出每個常見問題的錨點、問題與回答，供搜尋使用 */
export function extractQuestions(
  body: string,
): { id: string; question: string; answer: string }[] {
  const faq = sections(parseMarkdown(body)).find((section) => section.id === FAQ_SECTION_ID);
  const questions: { id: string; question: string; answer: string }[] = [];
  for (const node of faq?.content ?? []) {
    if (node.type === 'heading' && node.depth === 3) {
      questions.push({ id: `faq-${questions.length + 1}`, question: headingText(node), answer: '' });
    } else {
      const current = questions.at(-1);
      if (current) current.answer += `${textOf(node)}\n`;
    }
  }
  return questions;
}

/** 文章的所有段落，包含自動產生的段落，供目錄與建置檢查使用 */
export function listSections(body: string): ArticleSection[] {
  const written = sections(parseMarkdown(body)).map(({ title }) => title);
  return [...identifySections(written), ...generatedSections];
}

/** 取出常見問題以外的句子與清單項目，以及所在段落的錨點，供搜尋使用 */
export function extractPassages(body: string): { id: string; text: string }[] {
  return sections(parseMarkdown(body)).flatMap(({ id, content }) =>
    id !== FAQ_SECTION_ID
      ? content.flatMap(sentencesOf).map((text) => ({ id, text }))
      : [],
  );
}

function sentencesOf(node: RootContent): string[] {
  if (node.type === 'listItem') return [textOf(node)];
  if (node.type === 'paragraph') {
    // 插圖以圖說搜尋；替代文字在畫面上看不到，不列入
    return (readFigure(node)?.caption ?? textOf(node))
      .split(/(?<=[。？！])/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence !== '' && !sentence.endsWith('：'));
  }
  // 表格的一列離開欄位標題後容易誤解，因此不列入
  if (node.type === 'blockquote' || node.type === 'list') return node.children.flatMap(sentencesOf);
  return [];
}

/** 去除 Markdown 語法、提醒區塊標記與引用標記後的純文字 */
function textOf(node: Root | RootContent): string {
  return splitCitations(toString(node, { includeImageAlt: false }).replace(/^\[![A-Z]+\]\s*/, ''))
    .map((part) => (part.type === 'text' ? part.value : ''))
    .join('')
    .replace(/(?<=[。，、；：？！」）])\s+/g, '') // 引用標記前後的空格
    .trim();
}

/** 整篇文章的純文字，用於估算閱讀時間 */
export function toPlainText(body: string): string {
  return textOf(parseMarkdown(body));
}

function citedIds(node: Root | Blockquote): Set<string> {
  const ids = new Set<string>();
  visit(node, 'text', (text) => {
    for (const part of splitCitations(text.value)) {
      if (part.type === 'citation') part.ids.forEach((id) => ids.add(id));
    }
  });
  return ids;
}

function sections(tree: Root) {
  const groups: { title: string; content: RootContent[] }[] = [];
  for (const node of tree.children) {
    if (node.type === 'heading' && node.depth === 2) {
      groups.push({ title: headingText(node), content: [] });
    } else {
      groups.at(-1)?.content.push(node);
    }
  }
  const ids = identifySections(groups.map(({ title }) => title)).map(({ id }) => id);
  return groups.map((group, index) => ({ id: ids[index]!, ...group }));
}

function headingText(heading: Heading): string {
  return toString(heading).trim();
}
