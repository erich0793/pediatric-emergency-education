import { unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import { defineConfig } from 'astro/config';
import remarkCjkFriendly from 'remark-cjk-friendly';
import { contentModes, resolveContentMode } from './src/config/content-mode.ts';
import { resolveDeployment } from './src/config/deployment.ts';
import { remarkArticle } from './src/lib/markdown/remark-article.ts';

const mode = resolveContentMode();
const { site, base } = resolveDeployment();

export default defineConfig({
  site,
  base,
  // GitHub Pages 以資料夾提供頁面，網址固定以斜線結尾，可避免多一次轉址。
  trailingSlash: 'always',
  outDir: contentModes[mode].outDir,
  // 各模式使用獨立快取，審稿預覽讀過的草稿不會殘留到正式建置。
  cacheDir: `./node_modules/.astro/${mode}`,

  integrations: [mdx()],
  markdown: {
    syntaxHighlight: false,
    processor: unified({
      // remarkCjkFriendly 修正「**粗體。**後面接中文」無法顯示粗體的問題
      remarkPlugins: [remarkCjkFriendly, remarkArticle],
      smartypants: false,
    }),
  },

  // 由瀏覽器強制執行：只能載入本站自己的檔案，不能連線到任何第三方。
  security: {
    csp: {
      directives: [
        "default-src 'none'",
        "img-src 'self'",
        "connect-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
      ],
    },
  },

  devToolbar: { enabled: false },
});
