# 測試用假文章

這裡的檔案只供自動化測試使用，**沒有任何醫學內容**，也不會出現在正式網站。

- `sample-*`：狀態為 `approved` 且 `published: true`，用來確認公開文章能正常顯示。
- `hidden-*`：草稿、待審、已核准但未發布、已封存。內容都含有 `UNAPPROVED-SENTINEL` 字樣，
  測試會確認這個字樣沒有出現在任何建置輸出中。

正式網站只讀取 `src/content/articles/`，不會讀取這個資料夾。
