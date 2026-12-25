/** 文章分享視窗：QR code、複製連結、手機原生分享、下載圖片 */
const dialog = document.querySelector<HTMLDialogElement>('[data-share-dialog]');
if (dialog) setUpShare(dialog);

function setUpShare(dialog: HTMLDialogElement) {
  const url = dialog.dataset.url!;
  const title = dialog.dataset.title!;
  const status = dialog.querySelector<HTMLElement>('[data-share-status]')!;
  const urlField = dialog.querySelector<HTMLInputElement>('[data-share-url]')!;
  const copyButton = dialog.querySelector<HTMLButtonElement>('[data-share-copy]')!;
  const nativeButton = dialog.querySelector<HTMLButtonElement>('[data-share-native]')!;

  for (const button of document.querySelectorAll('[data-share-open]')) {
    button.addEventListener('click', () => {
      status.textContent = '';
      dialog.showModal();
    });
  }

  dialog.querySelector('[data-share-close]')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog && !isInside(event, dialog)) dialog.close();
  });

  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = '已複製文章連結';
    } catch {
      urlField.focus();
      urlField.select();
      status.textContent = '無法自動複製，請複製上方已選取的網址';
    }
  });

  if (typeof navigator.share === 'function') {
    nativeButton.hidden = false;
    nativeButton.addEventListener('click', async () => {
      try {
        await navigator.share({ title, url });
      } catch (error) {
        // 使用者自己取消分享時不需要顯示錯誤
        if ((error as DOMException).name !== 'AbortError') {
          status.textContent = '無法開啟手機分享，請改用複製連結';
        }
      }
    });
  }
}

/** 點擊視窗外的背景時，事件目標也是 dialog 本身，因此要比對座標 */
function isInside(event: MouseEvent, element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  return (
    event.clientX >= box.left &&
    event.clientX <= box.right &&
    event.clientY >= box.top &&
    event.clientY <= box.bottom
  );
}
