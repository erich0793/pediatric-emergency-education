import type { Root } from 'mdast';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkCjkFriendly);

/** 解析文章內文。設定需與 astro.config.mjs 的 Markdown 設定一致，檢查結果才會等於實際畫面。 */
export function parseMarkdown(body: string): Root {
  return parser.parse(body);
}
