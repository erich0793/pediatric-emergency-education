/**
 * 一頁單張的字級：預設 12pt。一張 A4 放不下時，先把較長的警訊清單改成兩欄，
 * 仍然放不下才逐步縮小，最小 10pt。縮到 10pt 還是放不下時，會自動接到第二頁，不會裁掉內容。
 *
 * 量測用的複本套用和列印相同的版面（src/styles/print-pages.css 的 data-measure），
 * 因此手機與電腦的結果相同，也不受螢幕寬度影響。沒有 JavaScript 時，直接用 12pt 列印。
 */
const LARGEST = 12;
const SMALLEST = 10;
const STEP = 0.25;

const MM = 96 / 25.4;
/** A4 高 297mm，扣除上下邊界各 10mm，再保留 4mm，避免列印時多出一行就換頁 */
const PAGE_HEIGHT = (297 - 10 * 2 - 4) * MM;

const sheet = document.querySelector<HTMLElement>('[data-handout]');
if (sheet) {
  const size = findSize(sheet);
  document.documentElement.style.setProperty('--handout-size', `${size}pt`);
}

function findSize(sheet: HTMLElement): number {
  const copy = sheet.cloneNode(true) as HTMLElement;
  copy.dataset.measure = '';
  sheet.after(copy);

  // 審稿預覽的紅色警示也會印在第一頁
  const banner = document.querySelector('.review-banner')?.getBoundingClientRect().height ?? 0;
  let size = LARGEST;
  const isTooTall = () => {
    copy.style.setProperty('--handout-size', `${size}pt`);
    return copy.getBoundingClientRect().height + banner > PAGE_HEIGHT;
  };
  if (isTooTall()) {
    // 螢幕閱讀維持一欄，只有列印與量測時會變成兩欄
    copy.dataset.columns = '';
    sheet.dataset.columns = '';
  }
  while (isTooTall() && size > SMALLEST) size -= STEP;

  copy.remove();
  return size;
}
