/**
 * 內文引用
 *
 * 在句尾寫 [@參考資料id]，例如 [@nice-ng9]。
 * 同一句引用多筆時寫成 [@nice-ng9; @cps-croup]。
 */
const CITATION = /\[(@[a-z0-9-]+(?:\s*;\s*@[a-z0-9-]+)*)\]/g;

export type CitationPart =
  | { type: 'text'; value: string }
  | { type: 'citation'; ids: string[] };

/** 把一段文字拆成「一般文字」與「引用」 */
export function splitCitations(value: string): CitationPart[] {
  const parts: CitationPart[] = [];
  let cursor = 0;

  for (const match of value.matchAll(CITATION)) {
    if (match.index > cursor) {
      parts.push({ type: 'text', value: value.slice(cursor, match.index) });
    }
    const ids = (match[1] ?? '').split(';').map((id) => id.trim().replace(/^@/, ''));
    parts.push({ type: 'citation', ids });
    cursor = match.index + match[0].length;
  }

  if (cursor < value.length) parts.push({ type: 'text', value: value.slice(cursor) });
  return parts;
}

/** 看起來像引用、但格式不正確的文字，例如 [@NICE] 或 [＠nice-ng9] */
export function findMalformedCitations(value: string): string[] {
  const withoutValid = value.replace(CITATION, '');
  return withoutValid.match(/[[［【]\s*[@＠][^\]］】]*[\]］】]?/g) ?? [];
}
