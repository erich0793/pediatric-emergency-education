import type { Blockquote, Heading, PhrasingContent, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import {
  COURSE_SECTION_ID,
  FAQ_SECTION_ID,
  identifySections,
  writtenSections,
} from '../../config/article-sections.ts';
import { loadFigureSvg } from '../articles/figures.ts';
import { calloutTypes, findCalloutMarker, isCalloutType } from './callouts.ts';
import { splitCitations } from './citations.ts';
import { readFigure, type Figure } from './figures.ts';
import { isTimeline, markTimeline } from './timeline.ts';

/**
 * 把文章 Markdown 轉成網站需要的結構：
 *
 * 1. 每個大標題與它的內容包成一個 <section>，並給予固定錨點。
 * 2. FAQ 的每個問題包成一個區塊，錨點為 faq-1、faq-2……
 * 3. [!CAUTION] 等標記轉成提醒區塊。
 * 4. [@參考資料id] 轉成上標數字，連到文末的參考資料。
 * 5. 表格外加可捲動的容器，避免在小螢幕撐破版面。
 * 6. 「疾病通常如何發展？」的清單，每一項都以粗體的時間開頭時，顯示成時間軸。
 * 7. 插圖的 SVG 直接放進 <figure>，不另外產生圖片檔。
 *
 * 任何無法辨識的內容都會讓建置失敗，不會默默略過。
 */
export function remarkArticle() {
  return (tree: Root, file: VFile) => {
    transformCallouts(tree);
    transformCitations(tree, referenceNumbers(file));
    wrapTables(tree);
    embedFigures(tree, file);
    tree.children = groupSections(tree.children, allowsCustomHeadings(file));
  };
}

/** 指引類文章與閱讀筆記（設定區有 book）可以自訂大標題；內文的規則已經由 body-rules.ts 檢查 */
function allowsCustomHeadings(file: VFile): boolean {
  const { kind, book } = file.data.astro?.frontmatter ?? {};
  return kind === 'guide' || book !== undefined;
}

/** 參考資料的編號就是它在 front matter 清單中的順序 */
function referenceNumbers(file: VFile): Map<string, number> {
  const references: unknown = file.data.astro?.frontmatter?.references;
  if (!Array.isArray(references)) return new Map();
  return new Map(
    references.map((reference: { id?: unknown }, index) => [String(reference?.id), index + 1]),
  );
}

function transformCallouts(tree: Root) {
  visit(tree, 'blockquote', (node: Blockquote) => {
    const marker = findCalloutMarker(node);
    if (!marker) return;
    if (!isCalloutType(marker.name)) {
      throw new Error(
        `不支援的提醒區塊 [!${marker.name}]，請使用 ${Object.keys(calloutTypes).join('、')}`,
      );
    }

    const { variant, title } = calloutTypes[marker.name];
    marker.textNode.value = marker.textNode.value.slice(marker.length);

    const firstParagraph = node.children[0];
    if (firstParagraph && toString(firstParagraph).trim() === '') node.children.shift();

    node.data = {
      hName: 'div',
      hProperties: { className: ['callout', `callout--${variant}`] },
    };
    node.children.unshift({
      type: 'paragraph',
      data: { hProperties: { className: ['callout__title'] } },
      children: [{ type: 'text', value: title }],
    });
  });
}

function transformCitations(tree: Root, numbers: Map<string, number>) {
  visit(tree, 'text', (node, index, parent) => {
    if (!parent || index === undefined) return;
    const parts = splitCitations(node.value);
    if (!parts.some((part) => part.type === 'citation')) return;

    const replacement = parts.map((part, position): PhrasingContent => {
      if (part.type === 'text') {
        // 作者在引用前習慣空一格，顯示時去除，讓編號緊接在句尾
        const isBeforeCitation = parts[position + 1]?.type === 'citation';
        return { type: 'text', value: isBeforeCitation ? part.value.trimEnd() : part.value };
      }
      const links = part.ids.map((id) => {
        const number = numbers.get(id);
        if (!number) throw new Error(`內文引用了不存在的參考資料：[@${id}]`);
        return {
          type: 'element' as const,
          tagName: 'a',
          properties: { href: `#ref-${number}`, ariaLabel: `參考資料 ${number}` },
          children: [{ type: 'text' as const, value: `[${number}]` }],
        };
      });
      return {
        type: 'text',
        value: '',
        data: { hName: 'sup', hProperties: { className: ['cite'] }, hChildren: links },
      };
    });

    (parent.children as PhrasingContent[]).splice(index, 1, ...replacement);
    return [SKIP, index + replacement.length];
  });
}

function wrapTables(tree: Root) {
  visit(tree, 'table', (node, index, parent) => {
    if (!parent || index === undefined) return;
    parent.children[index] = wrap(
      'div',
      { className: ['table-scroll'], role: 'region', tabIndex: '0', ariaLabel: '表格' },
      [node],
    );
    return SKIP;
  });
}

function embedFigures(tree: Root, file: VFile) {
  let count = 0;
  visit(tree, 'paragraph', (node, index, parent) => {
    const figure = readFigure(node);
    if (!figure || !parent || index === undefined) return;
    count += 1;
    parent.children[index] = {
      type: 'blockquote',
      data: {
        hName: 'figure',
        hProperties: { className: ['figure'], dataFigure: figure.id },
        hChildren: [
          figureContent(file, figure, `figure-${count}`),
          element('figcaption', [{ type: 'text', value: figure.caption }]),
        ],
      },
      children: [],
    };
    return SKIP;
  });
}

/** 還沒畫好的插圖，在草稿顯示說明，醫師仍然可以先審閱文字；其他文章一律停止建置 */
function figureContent(file: VFile, figure: Figure, prefix: string) {
  try {
    return loadFigureSvg(file.path, figure, prefix);
  } catch (error) {
    const status: unknown = file.data.astro?.frontmatter?.reviewStatus;
    if (status !== 'draft' && status !== 'pending_review') {
      throw new Error(`插圖「${figure.id}」無法使用：${(error as Error).message}`);
    }
    return element('p', [{ type: 'text', value: `插圖「${figure.id}」還沒有完成：${figure.alt}` }]);
  }
}

function element(tagName: string, children: { type: 'text'; value: string }[]) {
  return { type: 'element' as const, tagName, properties: {}, children };
}

function groupSections(nodes: RootContent[], allowCustomHeadings: boolean): RootContent[] {
  const groups = splitByHeading(nodes, 2);
  const titles = groups.flatMap(({ heading }) => (heading ? [toString(heading).trim()] : []));
  const ids = identifySections(titles).map(({ id }) => id);

  const unknown = titles.find((title) => !writtenSections.some(({ heading }) => heading === title));
  if (unknown !== undefined && !allowCustomHeadings) {
    throw new Error(`文章出現未定義的大標題「${unknown}」，請依照文章模板的標題撰寫`);
  }

  return groups.map(({ heading, content }) => {
    if (!heading) return wrap('div', { className: ['article-preamble'] }, content);

    const id = ids.shift()!;
    setHeadingId(heading, id);
    if (id === COURSE_SECTION_ID) content.filter(isTimeline).forEach(markTimeline);
    const body = id === FAQ_SECTION_ID ? groupQuestions(content) : content;
    return wrap('section', { className: ['article-section'] }, [heading, ...body]);
  });
}

function groupQuestions(nodes: RootContent[]): RootContent[] {
  let count = 0;
  return splitByHeading(nodes, 3).flatMap(({ heading, content }) => {
    if (!heading) return content;
    count += 1;
    setHeadingId(heading, `faq-${count}`);
    return [wrap('div', { className: ['faq-item'] }, [heading, ...content])];
  });
}

function splitByHeading(nodes: RootContent[], depth: number) {
  const groups: { heading: Heading | null; content: RootContent[] }[] = [];
  for (const node of nodes) {
    if (node.type === 'heading' && node.depth === depth) {
      groups.push({ heading: node, content: [] });
    } else {
      const current = groups.at(-1);
      if (current) current.content.push(node);
      else groups.push({ heading: null, content: [node] });
    }
  }
  return groups;
}

function setHeadingId(heading: Heading, id: string) {
  heading.data = { ...heading.data, ...{ hProperties: { id } } };
}

/** mdast 沒有通用容器節點，借用 blockquote 並指定輸出的 HTML 標籤 */
function wrap(
  tagName: string,
  hProperties: Record<string, string | string[]>,
  children: RootContent[],
): RootContent {
  return {
    type: 'blockquote',
    data: { hName: tagName, hProperties },
    children: children as Blockquote['children'],
  };
}
