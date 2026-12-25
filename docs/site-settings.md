# 網站設定

## 常用設定的位置

| 想更改的內容 | 檔案 |
|---|---|
| 網站名稱、標語、簡介、作者公開名稱與聲明 | [`src/config/site.ts`](../src/config/site.ts) |
| 疾病分類的名稱與說明 | [`src/config/categories.ts`](../src/config/categories.ts) |
| 顏色、字級與間距 | [`src/styles/tokens.css`](../src/styles/tokens.css) |
| 關於、使用聲明與隱私說明 | `src/pages/` 的 `about.astro`、`disclaimer.astro`、`privacy.astro` |
| 首頁的文章順序 | 每篇文章的 `homeOrder`，數字小的在前 |

更改名稱、標語或顏色之後，請重新產生社群分享圖與手機圖示：

```bash
npm run images
```

分類的 `id` 會寫在文章與網址中，設定後請勿更改；名稱與說明可以隨時修改。

## 自訂網域

使用自訂網域後，網址不再包含 GitHub 帳號名稱，未來更換託管服務時，QR code 也能繼續使用。

> [!IMPORTANT]
> 註冊網域時，請選擇提供**網域隱私保護（WHOIS privacy）**的服務商，否則註冊人的姓名與聯絡方式可能會公開。

1. 依照 [GitHub 的說明](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)，在網域服務商完成 DNS 設定。
2. 在 repository 的 **Settings → Pages → Custom domain** 填入網域，等待檢查通過後，勾選 **Enforce HTTPS**。
3. 在 **Settings → Secrets and variables → Actions → Variables** 新增 repository variable：

   | 名稱 | 內容 |
   |---|---|
   | `SITE_URL` | `https://` 加上您的網域，例如 `https://example.com`，不含路徑 |

4. 開啟 **Actions → 檢查與發布 → Run workflow**，重新發布網站。
5. 掃描網站上新的 QR code，以及已經印製的舊 QR code，確認都能開啟文章。

沒有設定 `SITE_URL` 時，網址會依照 repository 的擁有者與名稱自動產生。只有網站不在網域根目錄時，才需要再新增 `BASE_PATH`，例如 `/kids`。

## 不能公開的字詞

自動檢查能找出電子郵件、電話等固定格式，但不知道您的真實姓名與任職機構。請自行設定要比對的字詞，每行一個，例如中文與英文姓名、任職機構的全名與簡稱、員工編號、電話。

- **在自己的電腦**：建立 `private/sensitive-terms.txt`。這個檔案不會上傳。
- **在 GitHub**：到 **Settings → Secrets and variables → Actions → Secrets**，新增名稱為 `SENSITIVE_TERMS` 的 repository secret。

找到時，檢查結果只會顯示「第幾個字詞」，不會印出內容。請不要填入 GitHub 帳號名稱，因為它本來就會出現在網址中。

## 搜尋引擎

每次發布都會自動產生 `sitemap.xml`、`robots.txt`、標準網址（canonical）與結構化資料，只包含已核准的文章。

搜尋引擎只讀取網域根目錄的 `robots.txt`。使用 `github.io` 的專案網址時，本站位於子路徑，因此 `robots.txt` 在使用自訂網域後才會生效；這不影響網站被收錄。

## 自動檢查與發布

設定檔是 [`.github/workflows/site.yml`](../.github/workflows/site.yml)。不需要設定任何金鑰。
