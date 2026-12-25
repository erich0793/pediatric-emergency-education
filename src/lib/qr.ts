import QRCode from 'qrcode';

/**
 * 產生 QR code。全部在建置時於本機完成，不會把網址傳給外部服務。
 * 四周保留 4 格空白（QR 標準的最低要求），列印後才容易掃描。
 */
const options = { errorCorrectionLevel: 'M', margin: 4 } as const;

/** 可以下載的圖片 */
export function createQrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, { ...options, type: 'png', scale: 24 });
}

/** 直接寫在頁面裡的 SVG，供列印版使用；列印時才下載圖片，可能來不及出現 */
export function createQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { ...options, type: 'svg' });
}
