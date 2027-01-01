/**
 * 全站設定（唯一來源）
 *
 * 網站名稱、作者公開名稱、聲明文字都集中在這裡，其他檔案一律引用，不另外寫死。
 *
 * 這個檔案會公開。請勿填入真實姓名、任職醫院、聯絡方式或未經確認的專業資格。
 */
export const site = {
  name: 'Erich醫師的兒急筆記',
  englishName: "Erich's Pediatric Emergency Notes",
  tagline: '用簡單的方式，理解孩子的疾病。',

  /** 首頁使用的短版簡介 */
  intro: '由 Erich醫師整理的兒童常見疾病知識，幫助家長理解疾病與症狀。',

  /** 搜尋引擎與社群分享使用的完整簡介 */
  description:
    '由 Erich醫師整理的兒童常見疾病知識，透過簡單易懂的文字，幫助家長了解孩子的症狀、疾病自然病程，以及常見醫療處置背後的原因。',

  /** 作者的公開名稱 */
  author: 'Erich醫師',

  /**
   * 可以出現在文章 author 與 reviewer 欄位的名稱。
   * 不在這份名單內的名稱會讓建置失敗，避免誤填真實姓名。
   */
  publicNames: ['Erich醫師'],

  /** 首頁、疾病列表、症狀頁與使用聲明最上方的提醒 */
  emergencyNotice: {
    title: '孩子情況緊急時，請不要先查網站',
    text: '請立即撥打 119，或前往最近的急診。',
  },

  independenceNotice:
    '本站為醫師個人整理之疾病衛教資源，不代表任職醫療機構之官方衛教指引。',

  /** 閱讀筆記列表與每篇筆記最上方的說明 */
  noteNotice:
    '閱讀筆記是 Erich醫師讀書之後的個人心得，不是疾病衛教或醫療建議，也不能取代原書。',

  careNotice:
    '本站內容為一般醫學教育，不能取代醫師對您孩子的個別診療。若您擔心孩子的狀況，請直接就醫。',

  language: 'zh-Hant-TW',
  openGraphLocale: 'zh_TW',

  /**
   * 預設的部署位置。
   * GitHub Actions 會依實際的 repository 自動覆寫；使用自訂網域時請看 docs/site-settings.md。
   */
  defaultSiteUrl: 'https://erich0793.github.io',
  defaultBasePath: '/pediatric-emergency-education',
} as const;
