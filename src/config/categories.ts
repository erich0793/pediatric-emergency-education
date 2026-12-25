/**
 * 疾病分類
 *
 * id 會寫在每篇文章的 category 欄位，也會成為列表頁的錨點網址，設定後請勿更改。
 */
export const categories = [
  {
    id: 'fever-infection',
    name: '發燒與感染',
    description: '發燒，以及常見的病毒與細菌感染',
  },
  {
    id: 'respiratory',
    name: '呼吸道疾病',
    description: '咳嗽、鼻塞、喘與呼吸有雜音',
  },
  {
    id: 'gastrointestinal',
    name: '腸胃道疾病',
    description: '嘔吐、腹瀉與腹痛',
  },
  {
    id: 'neurology',
    name: '神經系統',
    description: '抽搐、頭痛與意識變化',
  },
  {
    id: 'injury',
    name: '意外傷害',
    description: '跌倒、撞傷、燙傷與誤食',
  },
  {
    id: 'other',
    name: '其他常見疾病',
    description: '皮膚、過敏與其他問題',
  },
] as const;

export type CategoryId = (typeof categories)[number]['id'];

export const categoryIds = categories.map((category) => category.id) as [
  CategoryId,
  ...CategoryId[],
];

export function getCategory(id: CategoryId) {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error(`找不到分類：${id}`);
  return category;
}
