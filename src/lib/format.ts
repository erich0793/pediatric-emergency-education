/** 2026-12-24 → 2026 年 12 月 24 日 */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${year} 年 ${month} 月 ${day} 日`;
}

/** 2026-12-24 → 2026/12/24，用於空間較小的卡片 */
export function formatShortDate(isoDate: string): string {
  return isoDate.replaceAll('-', '/');
}

/** 台灣時間當天零時，供 RSS 與結構化資料使用 */
export function toTimestamp(isoDate: string): string {
  return `${isoDate}T00:00:00+08:00`;
}

const HAN_CHARACTERS_PER_MINUTE = 400;
const LATIN_WORDS_PER_MINUTE = 200;

/** 粗估閱讀時間（分鐘），至少 1 分鐘 */
export function readingMinutes(text: string): number {
  const characters = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = text.match(/[A-Za-z0-9]+/g)?.length ?? 0;
  const minutes = characters / HAN_CHARACTERS_PER_MINUTE + words / LATIN_WORDS_PER_MINUTE;
  return Math.max(1, Math.round(minutes));
}
