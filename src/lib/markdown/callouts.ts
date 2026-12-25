import type { Blockquote, Text } from 'mdast';

/**
 * 提醒區塊
 *
 * 採用 GitHub 的提醒語法，因此在 GitHub 或 VS Code 預覽時也看得到正確樣式：
 *
 * > [!CAUTION]
 * > 出現任何一項，請撥打 119 或立即前往急診……
 */
export const calloutTypes = {
  IMPORTANT: { variant: 'key', title: '重點' },
  WARNING: { variant: 'reminder', title: '提醒' },
  CAUTION: { variant: 'danger', title: '危險警訊' },
  NOTE: { variant: 'note', title: '補充說明' },
} as const;

export type CalloutType = keyof typeof calloutTypes;

const MARKER = /^\[!([A-Za-z]+)\][ \t]*(?:\r?\n|$)/;

/** 找出引用區塊開頭的 [!TYPE] 標記；一般引用會回傳 null。 */
export function findCalloutMarker(
  node: Blockquote,
): { name: string; textNode: Text; length: number } | null {
  const paragraph = node.children[0];
  if (paragraph?.type !== 'paragraph') return null;
  const textNode = paragraph.children[0];
  if (textNode?.type !== 'text') return null;
  const match = MARKER.exec(textNode.value);
  if (!match?.[1]) return null;
  return { name: match[1].toUpperCase(), textNode, length: match[0].length };
}

export function isCalloutType(name: string): name is CalloutType {
  return Object.hasOwn(calloutTypes, name);
}
