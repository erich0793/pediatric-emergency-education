# 新增文章

## 請 Claude 協助（建議）

在 Claude Code 開啟這個專案，說明疾病名稱與需求，例如：

> 新增一篇「手足口病」的文章，請查證來源後建立待審稿。

Claude 會建立草稿、查證來源並執行檢查。草稿一律是「待醫師審閱」，不會公開。完成審閱後，請依照[核准方式](../MEDICAL_REVIEW.md#核准方式)輸入核准句。

## 自己新增

### 1. 建立檔案

```bash
npm run article new
```

依照畫面輸入中文病名、英文病名、網址代號與分類，草稿會建立在 `private/articles/`。

> [!IMPORTANT]
> 網址代號會印在 QR code 上，公開後不可更改。請使用簡短而且不會改變的英文病名，例如 `croup`，不要加入年份或版本。

### 2. 撰寫內容

用任何文字編輯器開啟檔案，把所有 `【待填寫：…】` 換成內容。寫法見[內容撰寫指南](../CONTENT_GUIDE.md)。

### 3. 檢查與預覽

```bash
npm run check:drafts
```

```bash
npm run dev:review
```

### 4. 審閱與核准

完成[檢查表](../MEDICAL_REVIEW.md#醫師審閱檢查表)後，執行下面的指令，並把 `croup` 換成這篇文章的網址代號：

```bash
npm run article approve croup
```

核准後，檔案會移到 `src/content/articles/`。

### 5. 送出

建立分支、儲存並上傳：

```bash
git switch -c add-croup
```

```bash
git add src/content/articles
```

```bash
git commit -m "新增哮吼文章 1.0.0"
```

```bash
git push -u origin add-croup
```

到 GitHub 建立 pull request，所有檢查通過後合併，文章就會發布。

## 草稿放在哪裡

草稿放在專案的 `private/` 資料夾。這個資料夾**不會上傳**，電腦損壞或雲端工作環境結束時，內容就會消失，因此需要另外備份。

建議建立一個**私人** repository 存放草稿，再複製到專案的 `private` 資料夾：

```bash
git clone https://github.com/<帳號>/<私人-repository>.git private
```

資料夾結構：

```text
private/
├── articles/            草稿，每篇一個 .md 檔案
├── review/              審稿資料
└── sensitive-terms.txt  不能公開的字詞
```
