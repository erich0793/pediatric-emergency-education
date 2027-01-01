import { defineCollection } from 'astro:content';
import { resolveContentMode } from './config/content-mode.ts';
import { reviewedArticles, reviewedNotes } from './lib/articles/loader.ts';
import { articleSchema } from './lib/articles/schema.ts';
import { noteSchema } from './lib/notes/schema.ts';

const mode = resolveContentMode();

const articles = defineCollection({ loader: reviewedArticles(mode), schema: articleSchema });
const notes = defineCollection({ loader: reviewedNotes(mode), schema: noteSchema });

export const collections = { articles, notes };
