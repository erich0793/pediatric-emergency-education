import type { Emphasis, List, Paragraph, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';

/**
 * 病程時間軸
 *
 * 「疾病通常如何發展？」的清單，每一項都用粗體的時間開頭時，自動顯示成直式時間軸：
 *
 * - **第 1–3 天**：說明文字
 * - **接下來 1–2 週**：說明文字
 *
 * 不新增 Markdown 語法。只加上樣式需要的 class，文字、順序與清單結構都不改變；
 * 有任何一項不是時間時，整份清單維持原樣，不會只轉換一半。
 */
const NUMBER = '(?:\\d+(?:\\.\\d+)?|[一二三四五六七八九十兩半幾數]+)';
const RANGE = `${NUMBER}(?:(?:[-–—~]|到|至|或)${NUMBER})?`;
const UNIT = '(?:分鐘|個?小時|天|日|晚|週|周|個?星期|個?禮拜|個月|年)半?';
/** 第 1–3 天、24 小時、第 1 天到第 2 週 */
const SPAN = `第?${RANGE}${UNIT}(?:(?:[-–—~]|到|至)第?${RANGE}${UNIT})?`;
/** 接下來、最初、大約…… */
const LEAD =
  '(?:(?:最初|剛開始|一?開始|接下來|接著|隨後|之後|後續|最後|前|後|頭|再過|大?約|通常|超過)的?){0,2}';
/** 以某件事當作起點，例如「出現症狀後」「發病第」 */
const EVENT = '(?:\\p{Script=Han}{1,8}(?:前|後|起|的|(?=第)))?';
const TAIL = '(?:以內|之內|內|以後|之後|後|以前|之前|前|以上|左右|前後|起|開始)?';
/** 後面可以用括號補充，例如「第 7–10 天（恢復期）」 */
const NOTE = '(?:\\([^()]{1,20}\\))?';

const TIME = new RegExp(
  [
    `^${EVENT}${LEAD}${SPAN}${TAIL}${NOTE}$`,
    // 「發病 24 小時內」：事件後面直接接時間時，必須寫出「內」或「後」，才不會誤判成條件
    `^\\p{Script=Han}{2,6}${SPAN}(?:以內|之內|內|以後|之後|後)${NOTE}$`,
    `^(?:\\p{Script=Han}{1,8})?(?:當天|當日|當晚|隔天|隔日)${NOTE}$`,
  ].join('|'),
  'u',
);

/** 年齡與頻率也有數字和單位，但不是病程的時間 */
const NOT_TIME = /歲|未滿|每|次/;

/** 粗體之後的第一個標點，跟著時間放在同一行，下一行才不會以標點開頭 */
const SEPARATOR = /^\s*[：:，,]\s*/;

/** 是不是病程的時間，例如「第 1–3 天」「24 小時內」「接下來 1–2 週」 */
export function isTimeLabel(label: string): boolean {
  const text = label
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[:,。]$/, '');
  return !NOT_TIME.test(text) && TIME.test(text);
}

/** 有 2 項以上，而且每一項都以粗體的時間開頭。編號清單的數字有意義，不轉換 */
export function isTimeline(node: RootContent): node is List {
  return (
    node.type === 'list' &&
    !node.ordered &&
    node.children.length >= 2 &&
    node.children.every((item) => {
      const paragraph = item.children[0];
      const label = paragraph?.type === 'paragraph' ? paragraph.children[0] : undefined;
      return label?.type === 'strong' && isTimeLabel(toString(label));
    })
  );
}

export function markTimeline(list: List): void {
  list.data = {
    ...list.data,
    // Safari 的螢幕閱讀器會略過沒有項目符號的清單，明確標示 role 才會念出項數
    ...{ hProperties: { className: ['timeline'], role: 'list' } },
  };
  for (const item of list.children) wrapLabel(item.children[0] as Paragraph);
}

/** 把時間與後面的冒號包成一組。mdast 沒有通用的行內容器，借用 emphasis 並指定輸出的標籤 */
function wrapLabel(paragraph: Paragraph): void {
  const [label, next, ...rest] = paragraph.children;
  if (!label) return;

  const group: Emphasis = {
    type: 'emphasis',
    data: { hName: 'span', hProperties: { className: ['timeline__time'] } },
    children: [label],
  };
  const separator = next?.type === 'text' ? SEPARATOR.exec(next.value)?.[0] : undefined;
  if (next?.type === 'text' && separator) {
    group.children.push({ type: 'text', value: separator.trim() });
    next.value = next.value.slice(separator.length);
  }
  paragraph.children = [group, ...(next ? [next] : []), ...rest];
}
