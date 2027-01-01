# Erich醫師的兒急筆記

**Erich's Pediatric Emergency Notes**

> 用簡單的方式，理解孩子的疾病。

由 Erich醫師整理的兒童常見疾病知識，透過簡單易懂的文字，幫助家長了解孩子的症狀、疾病自然病程，以及常見醫療處置背後的原因。

- **網站**：<https://erich0793.github.io/pediatric-emergency-education/>
- **使用情境**：家長在急診掃描 QR code，直接開啟該疾病的文章。

## 請先了解

- 本站為醫師個人整理之疾病衛教資源，不代表任職醫療機構之官方衛教指引。
- 內容為一般醫學教育，不能取代醫師診療，也不提供個別診斷、諮詢或藥物劑量。
- 孩子情況緊急時，請立即撥打 119，或前往最近的急診。

## 文章如何公開

```text
私人草稿 → 醫師逐字審閱並核准 → 移到公開資料夾 → 自動檢查 → 發布
```

網站只會輸出**同時**符合以下兩項的文章：

```yaml
reviewStatus: approved
published: true
```

這項規則在建置網站時強制執行，並由自動化測試驗證；不符合的文章不會出現在頁面、搜尋、Sitemap、RSS 或任何公開檔案。
尚未核准的草稿放在 `private/`，不會上傳到這個公開的 repository。

## 我想要……

| 想做的事 | 說明文件 |
|---|---|
| 新增一篇文章 | [新增文章](docs/add-article.md) |
| 修改、下架文章，或更改網址 | [修改文章](docs/edit-article.md) |
| 新增閱讀筆記 | [新增閱讀筆記](docs/add-note.md) |
| 審閱並核准醫學內容 | [醫學內容審核流程](MEDICAL_REVIEW.md) |
| 了解文章的寫法與格式 | [內容撰寫指南](CONTENT_GUIDE.md) |
| 第一次發布，或處理發布失敗 | [發布到 GitHub Pages](docs/deploy-github-pages.md) |
| 更改名稱、分類、顏色或網域 | [網站設定](docs/site-settings.md) |
| 調整外觀 | [設計系統](docs/design-system.md) |
| 了解隱私規則 | [隱私](PRIVACY.md) |
| 回報錯誤或參與修改 | [參與方式](CONTRIBUTING.md) |

## 在自己的電腦執行

需要先安裝 [Git](https://git-scm.com/) 與 [Node.js 24](https://nodejs.org/)。

下載專案並安裝套件：

```bash
git clone https://github.com/erich0793/pediatric-emergency-education.git
```

```bash
cd pediatric-emergency-education
```

```bash
npm ci
```

啟動預覽，再用瀏覽器開啟畫面上顯示的網址：

```bash
npm run dev
```

### 常用指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 預覽正式網站，只顯示已核准的文章 |
| `npm run dev:review` | 預覽包含待審稿的網站，每一頁都會標示「待審稿預覽」 |
| `npm run article` | 列出文章。加上 `new`、`revise` 或 `approve` 可以新增、修改與核准 |
| `npm run note` | 列出閱讀筆記。加上 `revise` 或 `approve` 可以修改與核准 |
| `npm run check` | 執行所有快速檢查：型別、文章、網址與版本、敏感資訊、單元測試 |
| `npm run check:drafts` | 檢查 `private/` 的待審稿 |
| `npm run build` | 建置正式網站到 `dist/` |
| `npm run check:dist` | 檢查 `dist/`：未核准內容、連結、搜尋、Sitemap 與 QR code |
| `npm run test:build` | 實際建置網站，驗證未核准的文章無法公開 |
| `npm run test:e2e` | 瀏覽器測試，第一次使用前先執行 `npx playwright install` |
| `npm run lighthouse` | 用 Lighthouse 量測效能、無障礙、最佳做法與 SEO |

## 專案結構

```text
├── src/
│   ├── content/articles/   已核准、會公開的文章
│   ├── content/figures/    已公開文章使用的插圖（SVG）
│   ├── content/notes/      已核准、會公開的閱讀筆記
│   ├── config/             網站名稱、分類、文章架構與網址設定
│   ├── pages/              各個頁面
│   ├── layouts/            頁面與文章版型
│   ├── components/         搜尋、分享視窗、文章卡片等元件
│   ├── lib/                發布規則、文章檢查、搜尋與 QR code
│   ├── scripts/            在瀏覽器執行的程式，只有搜尋與分享
│   └── styles/             色彩、字級、間距與元件樣式
├── templates/              新文章與閱讀筆記的模板
├── scripts/                文章管理與檢查指令
├── tests/                  自動化測試
├── docs/                   操作教學
├── public/                 圖示與分享圖
└── private/                審稿工作區，只存在自己的電腦，不會上傳
```

使用 [Astro](https://astro.build/)、TypeScript 與 Markdown 製作成靜態網站。沒有後端、資料庫、帳號系統與第三方追蹤。

## 自動檢查

每次推送到 `main` 或 `claude/` 開頭的分支，以及每個 pull request，都會執行[檢查](.github/workflows/site.yml)。
只有 `main` 分支會發布，而且必須先通過所有檢查：

- **文章與程式**：文章格式、審核狀態、參考資料、已公開的網址與版本、型別、單元測試，並實際建置來驗證發布規則。
- **建置與公開內容**：未核准內容、站內連結、base path、搜尋索引、Sitemap、RSS、QR code、敏感資訊與 commit 身分。
- **瀏覽器**：320px 手機、Android Chrome、桌面 Chrome 與 iPhone Safari（WebKit）的版面、無障礙、搜尋與分享。

## 未來擴充

目前的架構保留以下空間，但第一版**沒有**實作：

- **多語言**：文章已有 `language` 欄位，網站文字集中在設定檔與元件。
- **互動式衛教**：文章可以使用 MDX，未來能加入概念圖或知識測驗。
- **與院方系統整合**：文章是獨立的 Markdown 檔案，院內審核與作者身分登記可以在其他系統處理，不必改變公開名稱。

第一版不提供線上診斷、症狀分流、問診、劑量計算、AI 聊天、會員、資料上傳與預約功能。

## 授權

目前沒有授權條款（No license）。未經同意，請勿重製、修改或散布本站的文章與程式。
