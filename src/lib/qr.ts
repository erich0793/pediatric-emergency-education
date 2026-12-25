import QRCode from 'qrcode';

/**
 * 產生 QR code 圖片。全部在建置時於本機完成，不會把網址傳給外部服務。
 * 四周保留 4 格空白（QR 標準的最低要求），列印後才容易掃描。
 */
export function createQrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 4,
    scale: 24,
  });
}
