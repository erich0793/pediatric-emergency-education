import { z } from 'astro/zod';
import { checkPublishing, publishingFields, referenceSchema, text } from '../articles/schema.ts';

/**
 * 閱讀筆記：Erich醫師讀書之後的個人心得，不是疾病衛教。
 *
 * 和疾病文章分開存放，因此不會出現在疾病列表、搜尋、症狀入口、一頁單張與 QR code 總覽。
 * 審核與發布的規則和文章完全相同。
 */
export const noteSchema = z
  .strictObject({
    ...publishingFields,
    title: text('筆記標題'),
    book: z.strictObject({
      title: text('書名'),
      originalTitle: text('原文書名').optional(),
      authors: z.array(text('作者')).min(1, '至少需要一位作者'),
      translators: z.array(text('譯者')).default([]),
      publisher: text('出版社'),
      /** 閱讀的那個版本的出版年 */
      year: z.number({ error: '出版年必須是數字' }).int().min(1900).max(2100),
    }),
    /** 另外補充的文獻；只寫個人心得時可以省略 */
    references: z.array(referenceSchema).default([]),
  })
  .superRefine(checkPublishing);

export type Note = z.output<typeof noteSchema>;
