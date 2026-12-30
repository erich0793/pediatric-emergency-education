/**
 * 首頁「您現在擔心什麼？」的症狀
 *
 * 只用來幫家長找到文章，不做分流、判斷或建議。
 * id 會寫在文章的 symptoms 欄位，也會成為網址 /symptoms/<id>/，設定後請勿更改。
 * 排列順序就是首頁的顯示順序。
 */
export const symptoms = [
  { id: 'fever', label: '發燒' },
  { id: 'cough', label: '咳嗽或會喘' },
  { id: 'vomit', label: '嘔吐或拉肚子' },
  { id: 'tummy', label: '肚子痛' },
  { id: 'rash', label: '起疹子' },
  { id: 'throat-ear', label: '喉嚨或耳朵痛' },
  { id: 'head', label: '撞到頭' },
  { id: 'wound', label: '受傷或流血' },
  { id: 'burn', label: '燙傷' },
  { id: 'swallow', label: '吞到東西或噎到' },
  { id: 'seizure', label: '抽搐或昏倒' },
  { id: 'headache', label: '頭痛或頭暈' },
  { id: 'chest', label: '胸口痛或心跳快' },
  { id: 'crying', label: '一直哭或不喝奶' },
  { id: 'newborn', label: '新生兒的疑問' },
  { id: 'eye', label: '眼睛紅或受傷' },
  { id: 'neck', label: '脖子痛或腫起來' },
  { id: 'bite', label: '被咬或被叮' },
  { id: 'limb', label: '手腳痛或不肯走路' },
  { id: 'pee', label: '尿尿或下體不舒服' },
] as const;

export type Symptom = (typeof symptoms)[number];
export type SymptomId = Symptom['id'];

export const symptomIds = symptoms.map((symptom) => symptom.id) as [SymptomId, ...SymptomId[]];

/** 每篇文章最多可以填幾個症狀 */
export const MAX_SYMPTOMS = 4;

/** 首頁與症狀頁都要顯示，家長才不會誤以為這是線上診斷 */
export const symptomNotice = '這裡只幫您找到文章，不能判斷孩子的病情。';
