# 修改文章

已公開的文章需要重新核准，才能更新。重新核准之前，網站會繼續顯示原本的版本。

## 修改內容

以哮吼（網址代號 `croup`）為例：

1. 建立修改用的草稿。這個指令會複製公開中的文章、提高版本，並把狀態改回「待醫師審閱」：

   ```bash
   npm run article revise croup
   ```

2. 修改 `private/articles/croup.md`。如果只是修正錯字，或醫療建議有重大改變，請依照[版本號規則](../CONTENT_GUIDE.md#版本號)調整 `version`。
3. 檢查與預覽：

   ```bash
   npm run check:drafts
   ```

   ```bash
   npm run dev:review
   ```

4. 完成審閱後核准：

   ```bash
   npm run article approve croup
   ```

5. 建立 pull request，檢查通過後合併。

也可以直接請 Claude 協助，例如：「修改哮吼文章，更新家長常見問題的第二題」。核准仍然必須由 Erich醫師親自輸入核准句。

## 緊急下架

發現內容可能影響病人安全時，請**先下架，再修改**。下架不需要重新核准：

1. 在 GitHub 開啟 `src/content/articles/` 內的文章，按下鉛筆圖示編輯。
2. 修改這兩行：

   ```yaml
   reviewStatus: archived
   published: false
   ```

3. 儲存並合併到 `main`。發布完成後，文章會從網站、搜尋與 Sitemap 移除，原本的網址會顯示說明頁，並提醒家長需要時直接就醫。

請保留檔案，不要刪除，網址才不會被其他文章使用。要重新公開時，執行 `npm run article revise croup`，修改後重新核准。

## 更改網址

QR code 可能已經印成紙本，因此**盡量不要更改網址**。必須更改時，要保留舊網址：

1. 把檔案改名，例如 `croup.md` 改成 `viral-croup.md`。
2. 修改設定，把舊的代號加到 `aliases`：

   ```yaml
   slug: viral-croup
   aliases: [croup]
   ```

3. 合併後，掃描舊的 QR code 會自動轉到新網址。

少了 `aliases` 時，自動檢查會擋下這次修改。
