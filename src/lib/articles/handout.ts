import type { PhrasingContent, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { DANGER_SECTION_ID, writtenSections } from '../../config/article-sections.ts';
import { calloutTypes, findCalloutMarker, isCalloutType } from '../markdown/callouts.ts';
import { splitCitations } from '../markdown/citations.ts';
import { parseMarkdown } from '../markdown/parse.ts';

/**
 * 一頁單張的「哪些情況需要立即就醫？」
 *
 * 內容全部取自文章，不新增也不改寫任何醫學文字：
 * 1. 依原順序保留整段文字，只去除引用編號。
 * 2. 引導句是固定寫法時，把就醫說法拿出來當成大標籤，其餘文字留在清單上方。
 * 3. 引導句有其他條件，或不是固定寫法時，不判斷等級，完整保留原句。
 * 4. 無法轉換的內容會出現錯誤，不會默默略過。
 */
export type CareLevel = 'call-119' | 'emergency' | 'same-day';

export interface HandoutBlock {
  /** null 代表沒有判斷等級 */
  level: CareLevel | null;
  /** 大標籤的文字，逐字取自引導句；沒有判斷等級時，使用提醒區塊原本的名稱 */
  label: string | null;
  /** 引導句拿掉標籤之後的文字，例如「出現任何一項」 */
  condition: string | null;
  html: string;
}

const dangerHeading = writtenSections.find(({ id }) => id === DANGER_SECTION_ID)!.heading;

/** 「條件，就醫說法：」。就醫說法只接受 CONTENT_GUIDE.md「就醫的急迫程度」列出的寫法 */
const LEAD =
  /^(?<condition>.+?)，(?<action>請撥打\s*119(?:\s*或立即前往急診)?|請立即前往急診|請當天就醫(?:；診所休診時，請前往急診)?)[：:。]?$/u;

/** 沒有附加條件的寫法。多了年齡、疾病等條件時不會符合，就不會被簡化成大標籤 */
const PLAIN_CONDITION =
  /^(?:沒有(?:上面|以上)的(?:警訊|情況)，但)?(?:有|出現)(?:(?:以下|下面|下列)?任何一項(?:警訊|情況)?|(?:以下|下面|下列)(?:警訊|情況))$/u;

export function extractHandoutBlocks(body: string): HandoutBlock[] {
  const blocks: HandoutBlock[] = [];
  let outside: RootContent[] = [];

  for (const node of dangerNodes(body)) {
    const callout = readCallout(node);
    if (!callout) {
      outside.push(node);
      continue;
    }
    blocks.push(...toBlocks(outside, null), ...toBlocks(callout.nodes, callout.title));
    outside = [];
  }
  return [...blocks, ...toBlocks(outside, null)];
}

/** 供文章檢查使用：在核准之前就發現無法印成單張的內容 */
export function findHandoutProblems(body: string): string[] {
  try {
    extractHandoutBlocks(body);
    return [];
  } catch (error) {
    return [(error as Error).message];
  }
}

function dangerNodes(body: string): RootContent[] {
  const { children } = parseMarkdown(body);
  const isTitle = (node: RootContent) => node.type === 'heading' && node.depth === 2;
  const start = children.findIndex(
    (node) => isTitle(node) && toString(node).trim() === dangerHeading,
  );
  if (start === -1) return [];
  const rest = children.slice(start + 1);
  const end = rest.findIndex(isTitle);
  return end === -1 ? rest : rest.slice(0, end);
}

function readCallout(node: RootContent): { title: string; nodes: RootContent[] } | null {
  if (node.type !== 'blockquote') return null;
  const marker = findCalloutMarker(node);
  if (!marker || !isCalloutType(marker.name)) return null;

  marker.textNode.value = marker.textNode.value.slice(marker.length);
  const [first, ...rest] = node.children;
  const isEmpty = first !== undefined && toString(first).trim() === '';
  return { title: calloutTypes[marker.name].title, nodes: isEmpty ? rest : node.children };
}

/** 每份「引導句＋清單」各成一塊，後面的清單才不會誤用前一份的等級 */
function toBlocks(nodes: RootContent[], title: string | null): HandoutBlock[] {
  const blocks: HandoutBlock[] = [];

  nodes.forEach((node, index) => {
    const isLead = node.type === 'paragraph' && nodes[index + 1]?.type === 'list';
    const lead = isLead ? readLead(plainText(node)) : null;
    const current = blocks.at(-1);
    // 提醒區塊以外的文字，接在清單後面時不屬於那一份清單
    const isAfterList =
      title === null && current?.level != null && nodes[index - 1]?.type === 'list';

    if (lead) {
      blocks.push({ ...lead, html: '' });
    } else if (!current || isLead || isAfterList || node.type === 'heading') {
      blocks.push({ level: null, label: title, condition: null, html: blockHtml(node) });
    } else {
      current.html += blockHtml(node);
    }
  });
  return blocks;
}

function readLead(text: string): Pick<HandoutBlock, 'level' | 'label' | 'condition'> | null {
  const { condition, action } = LEAD.exec(text)?.groups ?? {};
  if (!condition || !action || !PLAIN_CONDITION.test(condition)) return null;
  const level = action.includes('119')
    ? 'call-119'
    : action.startsWith('請立即')
      ? 'emergency'
      : 'same-day';
  return { level, label: action, condition };
}

function blockHtml(node: RootContent): string {
  switch (node.type) {
    case 'paragraph':
      return `<p>${inlineHtml(node.children)}</p>`;
    case 'heading':
      return `<h3>${inlineHtml(node.children)}</h3>`;
    case 'list': {
      const items = node.children.map(({ children: [first, ...rest] }) => {
        const start = first?.type === 'paragraph' ? inlineHtml(first.children) : first && blockHtml(first);
        return `<li>${start ?? ''}${rest.map(blockHtml).join('')}</li>`;
      });
      const start = node.ordered && node.start && node.start !== 1 ? ` start="${node.start}"` : '';
      return node.ordered ? `<ol${start}>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`;
    }
    case 'blockquote':
      return `<blockquote>${node.children.map(blockHtml).join('')}</blockquote>`;
    case 'table': {
      const rows = node.children.map(({ children }, index) => {
        const cells = children.map((cell) =>
          index === 0
            ? `<th scope="col">${inlineHtml(cell.children)}</th>`
            : `<td>${inlineHtml(cell.children)}</td>`,
        );
        return `<tr>${cells.join('')}</tr>`;
      });
      return `<table>${rows.join('')}</table>`;
    }
    case 'thematicBreak':
      return '';
    default:
      throw unsupported(node.type);
  }
}

function inlineHtml(nodes: PhrasingContent[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(withoutCitations(node.value));
        case 'inlineCode':
          return escapeHtml(node.value);
        case 'break':
          return '<br>';
        case 'strong':
          return `<strong>${inlineHtml(node.children)}</strong>`;
        case 'emphasis':
          return `<em>${inlineHtml(node.children)}</em>`;
        case 'delete':
          return `<del>${inlineHtml(node.children)}</del>`;
        // 紙本無法點選，只保留連結的文字
        case 'link':
        case 'linkReference':
          return inlineHtml(node.children);
        default:
          throw unsupported(node.type);
      }
    })
    .join('');
}

function unsupported(type: string): Error {
  return new Error(`「${dangerHeading}」含有無法印成一頁單張的內容（${type}），請改用文字或清單`);
}

function plainText(node: RootContent): string {
  return withoutCitations(toString(node)).trim();
}

/** 紙本不顯示引用編號，也去除作者在引用前後習慣加上的空格 */
function withoutCitations(value: string): string {
  const parts = splitCitations(value);
  if (!parts.some((part) => part.type === 'citation')) return value;
  return parts
    .map((part, index) => {
      if (part.type === 'citation') return '';
      return parts[index + 1]?.type === 'citation' ? part.value.trimEnd() : part.value;
    })
    .join('')
    .replace(/(?<=[。，、；：？！」）])\s+/g, '');
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
