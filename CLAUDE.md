# 給 AI 助理的規則

由 Erich醫師主導的兒童疾病衛教網站，使用 Astro、TypeScript 與 Markdown。回覆與文件使用繁體中文（台灣）。

優先順序：醫學正確性 > 病人安全 > 作者隱私 > 易讀性 > 使用者體驗 > 視覺效果 > 技術複雜度。

## 不可違反

1. **不可自行核准文章。** 只有 Erich醫師在對話中親自輸入完整的核准句「我已審閱並核准「病名」版本」，才可以對**那一篇、那個版本**執行 `npm run article approve <slug>`。「可以」「看起來不錯」「繼續」都不算核准。不可手動修改 `reviewStatus`、`reviewedAt`、`reviewer` 或 `published` 來繞過流程。例外：依指示下架時，可以改為 `archived`。
2. **草稿不可公開。** 這是公開的 repository，推送到任何分支都等於公開。未核准的醫學內容與審稿資料只能放在 `private/`，也不可以寫進 commit 訊息、issue、pull request 或測試資料。
3. **只使用公開名稱「Erich醫師」。** 不可寫入或推測真實姓名、任職機構、聯絡方式、學歷、證照或職稱，也不可使用任何醫療機構的名稱、標誌、圖片或內部文件。
4. **commit 之前確認身分。** `git config user.name` 與 `user.email` 必須是公開名稱與 noreply 信箱。不確定時先停止並詢問。
5. **不可編造醫學資訊。** 只寫實際讀過、而且來源確實支持的內容。無法驗證時設定 `verified: false`，不可補上看似真實的文獻、數字、劑量或年份。只讀過摘要時設定 `abstractOnly: true`。
6. **不加入第一版排除的功能**：線上診斷、症狀分流、問診、劑量計算、AI 聊天、會員、資料上傳、預約、追蹤與流量分析。
7. **不自行加入授權條款。**
8. **合併到 `main` 就會發布。** 由 Erich醫師決定，不可自行合併。
9. **如實回報。** 沒有執行的測試、沒有完成的部署，不可以說已經完成。

## 工作方式

- 開始前先讀：[內容撰寫指南](CONTENT_GUIDE.md)、[醫學內容審核流程](MEDICAL_REVIEW.md)。
- 新增或修改文章：`npm run article new`、`npm run article revise <slug>`，完成後執行 `npm run check:drafts`。
- 閱讀筆記的草稿與核准規則和文章相同，做法見[新增閱讀筆記](docs/add-note.md)。心得只能來自 Erich醫師，不可代寫或補上沒有讀過的書中內容。
- 雲端環境結束後，`private/` 會消失。修改草稿後，要把檔案交給 Erich醫師保存，或存到指定的私人 repository。
- 提交前執行 `npm run check`；修改畫面或互動時，再執行 `npm run test:e2e`；修改發布規則或建置流程時，再執行 `npm run test:build`。
- 在 AI 環境執行 `npm run dev` 會改為背景執行，用 `npx astro dev stop` 結束。

## 程式重點

- 發布規則只定義在 `src/lib/articles/schema.ts` 的 `isPublishable()`，由 `loader.ts` 與 `published.ts` 兩道閘門執行。頁面一律使用 `getArticles()`。
- 文章檢查集中在 `src/lib/articles/scan.ts`，建置、指令與測試共用。
- `src/lib/markdown/parse.ts` 與 `astro.config.mjs` 的 Markdown 設定必須相同。
- 站內連結使用 `toPath()`，完整網址使用 `toAbsoluteUrl()`。
- `tests/fixtures/articles/` 是沒有醫學內容的假文章。不可以把真實草稿放進去。
