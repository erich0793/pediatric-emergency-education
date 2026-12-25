# 發布到 GitHub Pages

第一次發布需要完成步驟 1–4。之後每次合併到 `main`，網站都會自動檢查並更新。

## 1. 保護電子郵件

> [!CAUTION]
> 請在合併之前完成。在 GitHub 網頁按下合併時，GitHub 會用您的帳號產生一筆紀錄；沒有開啟保護時，個人電子郵件會永久留在公開的歷史紀錄。

1. 開啟 [GitHub 的電子郵件設定](https://github.com/settings/emails)。
2. 勾選 **Keep my email addresses private**。
3. 勾選 **Block command line pushes that expose my email**。

設定後，GitHub 會改用 `…@users.noreply.github.com` 結尾的地址。這個地址也顯示在同一頁。

在自己的電腦使用 Git 時，請在專案資料夾執行下面兩個指令，並把第二行換成您的 noreply 地址：

```bash
git config user.name "Erich醫師"
```

```bash
git config user.email "您的 noreply 地址"
```

## 2. 啟用 GitHub Pages

1. 開啟 repository 的 **Settings → Pages**。
2. 在 **Build and deployment** 的 **Source** 選擇 **GitHub Actions**。

不需要選擇其他範本，專案已經包含發布設定。

## 3. 合併到 main

1. 在 repository 首頁建立 pull request，把修改的分支合併到 `main`。
2. 等待所有檢查顯示綠色勾號。
3. 確認「Files changed」內沒有草稿、個人資訊或醫療機構資料。
4. 按下 **Merge pull request**。

沒有任何已核准的文章時，也可以先發布首頁、作者介紹與聲明；疾病列表會說明文章正在準備中。

## 4. 確認網站

1. 開啟 **Actions**，等待「檢查與發布」完成。
2. 開啟網站：<https://erich0793.github.io/pediatric-emergency-education/>。
3. 用手機確認首頁、搜尋與文章。

發布後，程式會自動下載線上的每一個檔案，確認與檢查過的內容完全相同。

## 印製 QR code 之前

QR code 的內容就是文章網址，包含 GitHub 帳號、repository 名稱與文章的網址代號。

- **印製後，不要更改 GitHub 帳號或 repository 名稱。** repository 改名後，[GitHub 不會轉址原本的網站網址](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository)，已印製的 QR code 會失效。
- 如果打算使用自訂網域，請[先完成設定](site-settings.md#自訂網域)再印製。
- 先印一張樣本，用不同的手機在實際距離掃描。手持的單張建議邊長至少 3 公分，牆面海報需要更大；四周的白邊要保留。

## 檢查或發布失敗時

開啟 **Actions**，點選紅色叉號的項目，就會看到中文說明。

排除問題後，到 **Actions → 檢查與發布 → Run workflow**，選擇 `main` 並重新執行，下表稱為「重新發布」。請不要使用 Re-run，它可能因為重複的檔案而失敗。

| 訊息 | 處理方式 |
|---|---|
| 尚未啟用 GitHub Pages | 完成步驟 2，再重新發布 |
| GitHub Pages 的網址是……但網站設定為…… | 依照[自訂網域](site-settings.md#自訂網域)設定 `SITE_URL` |
| 網址「……」曾經公開，不可以消失 | 依照[更改網址](edit-article.md#更改網址)加上 `aliases` |
| 內容有修改，版本號必須大於…… | 依照[修改內容](edit-article.md#修改內容)重新核准 |
| 使用了個人電子郵件 | 見下方說明 |
| 可能有醫療機構名稱、不能公開的字詞 | 先移除再繼續。如果內容已經推送，請看[隱私](../PRIVACY.md#不小心公開時) |
| 線上網站檢查發現問題 | 通常是更新延遲，等幾分鐘後重新發布 |

### 使用了個人電子郵件

先完成步驟 1，再依出現的位置處理：

- **pull request**：如果是自己的 commit，需要改寫後重新推送，可以請 Claude 協助。如果是 GitHub 為了測試合併而產生的紀錄，它不會留在歷史中，完成步驟 1 之後就可以合併。
- **`main` 分支**：這筆紀錄已經公開。確定可以接受時，再重新發布；要清除紀錄，請看[隱私](../PRIVACY.md#不小心公開時)。

## 回復與停用

- **文章內容有誤**：依照[緊急下架](edit-article.md#緊急下架)處理。
- **畫面或功能有問題**：開啟造成問題的 pull request，按下 **Revert** 建立回復用的 pull request，檢查通過後合併。
- **需要停用整個網站**：依照 [GitHub 的說明](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)選擇 **Unpublish site**。
