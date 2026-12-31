import type { Paragraph, Root } from 'mdast';
import { visit } from 'unist-util-visit';

/**
 * 文章插圖
 *
 * 使用 Markdown 的圖片語法，寫成單獨一段，網址是「figure:代號」，標題是圖說。
 *
 * 這裡只處理 Markdown 的寫法。SVG 檔的檢查在 figure-svg.ts，檔案的位置在 articles/figures.ts。
 */
export interface Figure {
  /** 插圖代號，也就是 SVG 的檔名 */
  id: string;
  alt: string;
  caption: string;
}

const SCHEME = 'figure:';
const FIGURE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** 顯示在錯誤訊息的正確寫法 */
const EXAMPLE = '\x21[替代文字](figure:代號 "圖說")';

/** 寫法完全正確的插圖段落；其他段落回傳 null */
export function readFigure(node: Paragraph): Figure | null {
  const [image, ...others] = node.children;
  if (image?.type !== 'image' || others.length > 0 || !image.url.startsWith(SCHEME)) return null;
  const id = image.url.slice(SCHEME.length);
  const alt = image.alt?.trim();
  const caption = image.title?.trim();
  return FIGURE_ID.test(id) && alt && caption ? { id, alt, caption } : null;
}

/** 依照出現的順序列出文章的所有插圖，同一張圖用兩次時會出現兩次 */
export function findFigures(tree: Root): Figure[] {
  const figures: Figure[] = [];
  visit(tree, 'paragraph', (node) => {
    const figure = readFigure(node);
    if (figure) figures.push(figure);
  });
  return figures;
}

export function findFigureProblems(tree: Root): string[] {
  const problems: string[] = [];

  visit(tree, 'imageReference', () => {
    problems.push(`插圖必須寫成 ${EXAMPLE}`);
  });
  visit(tree, 'image', ({ url, alt, title }, _, parent) => {
    if (!url.startsWith(SCHEME)) {
      problems.push(`文章只能使用自行製作的插圖，請寫成 ${EXAMPLE}：${url}`);
      return;
    }
    const name = `插圖「${url.slice(SCHEME.length)}」`;
    if (!FIGURE_ID.test(url.slice(SCHEME.length))) {
      problems.push(`${name}的代號只能使用小寫英文、數字與連字號`);
    }
    if (parent?.type !== 'paragraph' || parent.children.length !== 1) {
      problems.push(`${name}必須單獨一段，前後各空一行`);
    }
    if (!alt?.trim()) problems.push(`${name}缺少替代文字`);
    if (!title?.trim()) problems.push(`${name}缺少圖說`);
    if (/[[［]\s*[@＠]/.test(`${alt ?? ''}${title ?? ''}`)) {
      problems.push(`${name}的替代文字與圖說不能放引用，請把引用寫在插圖前後的內文`);
    }
  });
  return problems;
}
