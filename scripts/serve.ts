/**
 * 在自己的電腦模擬 GitHub Pages，供預覽與自動化測試使用。
 *
 * 用法：node scripts/serve.ts [連接埠]
 *
 * 行為與 GitHub Pages 相同：網站放在 base path 之下、資料夾網址自動補上斜線、
 * 找不到的頁面顯示 404.html 並回傳 404、文字檔以 gzip 壓縮。
 */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { contentModes, resolveContentMode } from '../src/config/content-mode.ts';
import { resolveDeployment } from '../src/config/deployment.ts';

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/** 啟動伺服器，回傳網站首頁網址與關閉函式。port 為 0 時自動選擇可用的連接埠。 */
export async function serve(directory: string, base: string, port = 0) {
  const root = path.resolve(directory);
  const prefix = base === '/' ? '/' : `${base}/`;
  const read = (file: string) => readFile(file).catch(() => null);

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    const route = pathname.startsWith(prefix) ? decodeURIComponent(pathname.slice(prefix.length)) : null;
    const target = path.join(root, route ?? '');
    const isInside = target === root || target.startsWith(root + path.sep);

    let status = 200;
    let file = target;
    let content: Buffer | null = null;
    if (route !== null && isInside) {
      if (route === '' || route.endsWith('/')) file = path.join(target, 'index.html');
      content = await read(file);
      if (!content && (await read(path.join(target, 'index.html')))) {
        response.writeHead(301, { Location: `${pathname}/` }).end();
        return;
      }
    }
    if (!content) {
      status = 404;
      file = path.join(root, '404.html');
      content = (await read(file)) ?? Buffer.from('404');
    }

    const type = contentTypes[path.extname(file)] ?? 'application/octet-stream';
    const headers: Record<string, string> = { 'Content-Type': type, 'Cache-Control': 'max-age=600' };
    if (!type.startsWith('image/png') && request.headers['accept-encoding']?.includes('gzip')) {
      headers['Content-Encoding'] = 'gzip';
      content = gzipSync(content);
    }
    response.writeHead(status, headers).end(request.method === 'HEAD' ? undefined : content);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(port, '127.0.0.1', resolve);
  });
  const { port: actualPort } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${actualPort}${prefix}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

if (import.meta.main) {
  const mode = resolveContentMode();
  const root = path.resolve(import.meta.dirname, '..');
  const directory = path.join(root, contentModes[mode].outDir);
  const { url } = await serve(directory, resolveDeployment().base, Number(process.argv[2] ?? 4321));
  console.log(`預覽網址：${url}\n按 Ctrl+C 結束`);
}
