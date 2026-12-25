import { defineCollection } from 'astro:content';
import { resolveContentMode } from './config/content-mode.ts';
import { reviewedArticles } from './lib/articles/loader.ts';
import { articleSchema } from './lib/articles/schema.ts';

const articles = defineCollection({
  loader: reviewedArticles(resolveContentMode()),
  schema: articleSchema,
});

export const collections = { articles };
