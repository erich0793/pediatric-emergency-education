import { z } from 'astro/zod';
import { articleKinds } from '../../config/article-sections.ts';
import { categoryIds } from '../../config/categories.ts';
import { site } from '../../config/site.ts';
import { MAX_SYMPTOMS, symptomIds } from '../../config/symptoms.ts';

export const REVIEW_STATUSES = [
  'draft',
  'pending_review',
  'approved',
  'archived',
] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  draft: '草稿',
  pending_review: '待醫師審閱',
  approved: '已由醫師審閱並核准',
  archived: '已封存',
};

export const text = (label: string) =>
  z.string({ error: `${label}必須是文字` }).trim().min(1, `${label}不可空白`);

const slug = z
  .string({ error: 'slug 必須是文字' })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug 只能使用小寫英文、數字與單一連字號');

/** 日期一律轉成 YYYY-MM-DD 文字，避免時區造成前後差一天。 */
const isoDate = z.union([z.date(), z.string()]).transform((value, context) => {
  const day = value instanceof Date ? value.toISOString().slice(0, 10) : value.trim();
  const parsed = new Date(`${day}T00:00:00Z`);
  const isRealDate =
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === day;

  if (!isRealDate) {
    context.addIssue({ code: 'custom', message: '日期必須是有效的 YYYY-MM-DD' });
    return z.NEVER;
  }
  return day;
});

/** 只接受設定檔列出的公開名稱，避免誤填真實姓名。錯誤訊息刻意不顯示填入的內容。 */
const publicName = z
  .string()
  .refine((name) => (site.publicNames as readonly string[]).includes(name), {
    message: `只能使用 src/config/site.ts 的 publicNames 名單：${site.publicNames.join('、')}`,
  });

export const referenceSchema = z
  .strictObject({
    /** 內文引用用的代號，例如內文寫 [@nice-ng9] */
    id: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'reference id 只能使用小寫英文、數字與連字號'),
    title: text('文獻標題'),
    /** 發布機構或作者 */
    source: text('文獻機構或作者'),
    /** 出版或最後更新的年份；網頁沒有標示日期時填 null，不可自行推測 */
    year: z.number({ error: '文獻年份必須是數字，沒有標示時填 null' }).int().min(1900).max(2100).nullable(),
    /** 補充版本資訊，例如「2015 年發布，2021 年 8 月更新」 */
    edition: text('版本資訊').optional(),
    url: z
      .url({ protocol: /^https$/, error: '文獻網址必須以 https:// 開頭' })
      .optional(),
    doi: z
      .string()
      .regex(/^10\.\d{4,9}\/\S+$/, 'DOI 格式應為 10.xxxx/xxxxx，不含網址前綴')
      .optional(),
    accessedAt: isoDate,
    /** 是否已打開來源確認。false 會在頁面標示「待查證」，且文章無法核准。 */
    verified: z.boolean({ error: 'verified 必須是 true 或 false' }),
    /** 只核對過論文摘要、尚未閱讀全文時填 true，頁面會如實標示 */
    abstractOnly: z.boolean().default(false),
  })
  .refine((reference) => reference.url || reference.doi, {
    message: '文獻至少要有 url 或 doi',
  });

export type Reference = z.output<typeof referenceSchema>;

/**
 * 每一篇可以公開的內容都需要的欄位，疾病文章與閱讀筆記共用。
 * 審核與發布的規則因此完全相同，見下方的 checkPublishing 與 isPublishable。
 */
export const publishingFields = {
  /** 網址代號，疾病文章的代號會印在 QR code 上，發布後請勿更改 */
  slug,
  /** 改過網址時，把舊的 slug 留在這裡，舊 QR code 才能轉到新網址 */
  aliases: z.array(slug).default([]),
  summary: text('一句話摘要').max(90, '一句話摘要請控制在 90 字以內'),

  author: publicName,
  createdAt: isoDate,
  updatedAt: isoDate,
  version: z
    .string({ error: 'version 必須是文字，例如 1.0.0' })
    .regex(/^\d+\.\d+\.\d+$/, 'version 必須是三段數字，例如 1.0.0'),

  reviewStatus: z.enum(REVIEW_STATUSES, {
    error: `reviewStatus 只能是 ${REVIEW_STATUSES.join('、')}`,
  }),
  reviewedAt: isoDate.nullable(),
  reviewer: publicName.nullable(),
  published: z.boolean({ error: 'published 必須是 true 或 false' }),
};

type PublishingData = z.output<z.ZodObject<typeof publishingFields>> & { references: Reference[] };

/** 審核狀態、日期與參考資料是否互相符合 */
export function checkPublishing(entry: PublishingData, context: z.RefinementCtx) {
  const fail = (path: string, message: string) =>
    context.addIssue({ code: 'custom', path: [path], message });

  if (entry.updatedAt < entry.createdAt) {
    fail('updatedAt', '更新日期不可早於建立日期');
  }

  const ids = entry.references.map((reference) => reference.id);
  const repeatedIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (repeatedIds.length > 0) {
    fail('references', `參考資料 id 重複：${[...new Set(repeatedIds)].join('、')}`);
  }

  if (entry.aliases.includes(entry.slug)) {
    fail('aliases', 'aliases 不可包含目前的 slug');
  }

  if (entry.reviewStatus === 'approved') {
    if (!entry.reviewer) fail('reviewer', '已核准的文章必須填寫審閱者');
    if (!entry.reviewedAt) fail('reviewedAt', '已核准的文章必須填寫審閱日期');
    if (entry.reviewedAt && entry.reviewedAt < entry.updatedAt) {
      fail('reviewedAt', '文章在審閱之後又修改過，必須重新審閱才能維持 approved');
    }
    const unverified = entry.references.filter((reference) => !reference.verified);
    if (unverified.length > 0) {
      fail(
        'references',
        `仍有待查證的參考資料，不可核准：${unverified.map((item) => item.id).join('、')}`,
      );
    }
  }

  if (entry.reviewStatus === 'draft' || entry.reviewStatus === 'pending_review') {
    if (entry.published) {
      fail('published', `狀態是 ${entry.reviewStatus}，published 必須是 false`);
    }
    if (entry.reviewedAt || entry.reviewer) {
      fail('reviewedAt', '尚未核准的文章，reviewedAt 與 reviewer 必須是 null');
    }
  }
}

export const articleSchema = z
  .strictObject({
    ...publishingFields,
    title: text('中文病名'),
    englishTitle: text('英文病名'),
    /** 文章類型，決定大標題的規則，見 src/config/article-sections.ts */
    kind: z
      .enum(articleKinds, { error: `kind 只能是 ${articleKinds.join('、')}` })
      .default('disease'),
    category: z.enum(categoryIds, { error: `category 只能是 ${categoryIds.join('、')}` }),
    tags: z.array(text('標籤')).min(1, '至少需要一個標籤'),
    /** 家長可能會搜尋的說法與同義詞，例如「狗吠聲」 */
    searchTerms: z.array(text('搜尋詞')).default([]),
    /** 首頁「您現在擔心什麼？」的症狀代號，最貼近家長說法的放最前面 */
    symptoms: z
      .array(z.enum(symptomIds, { error: `symptoms 只能是 ${symptomIds.join('、')}` }))
      .max(MAX_SYMPTOMS, `symptoms 最多 ${MAX_SYMPTOMS} 個`)
      .refine((ids) => new Set(ids).size === ids.length, 'symptoms 不可重複')
      .default([]),
    /** 適用年齡 */
    ageGroup: text('適用年齡'),
    /** 適用限制：新生兒、早產兒、慢性病或免疫低下兒童 */
    scopeNote: text('適用限制'),
    /** 文章最上方的「先看重點」 */
    keyPoints: z.array(text('重點')).min(3, '重點至少 3 項').max(5, '重點最多 5 項'),
    /** 首頁「常見疾病」的排序，數字小的在前；不填則排在後面 */
    homeOrder: z.number().int().positive().optional(),
    /** 為未來的多語言版本預留，目前只有繁體中文 */
    language: z.literal('zh-Hant').default('zh-Hant'),

    references: z.array(referenceSchema).min(1, '至少需要一筆參考資料'),
  })
  .superRefine(checkPublishing);

export type Article = z.output<typeof articleSchema>;

/**
 * 發布規則（唯一定義）
 *
 * 必須同時符合「已核准」與「已設定發布」，文章與閱讀筆記才會出現在正式網站。
 */
export function isPublishable(
  article: Pick<Article, 'reviewStatus' | 'published'>,
): boolean {
  return article.reviewStatus === 'approved' && article.published === true;
}
