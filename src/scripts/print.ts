/** 列印按鈕。瀏覽器沒有列印功能時（例如部分 App 內建的瀏覽器）不顯示 */
if (typeof window.print === 'function') {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-print]')) {
    button.hidden = false;
    button.addEventListener('click', () => window.print());
  }
}
