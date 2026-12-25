import type { APIRoute } from 'astro';
import { getCategory } from '../config/categories.ts';
import { extractQuestions } from '../lib/articles/body-rules.ts';
import { getArticles } from '../lib/articles/published.ts';
import type { SearchDocument } from '../lib/search.ts';
import { articleRoute, toPath } from '../lib/url.ts';

export const GET: APIRoute = async () => {
  const documents = (await getArticles()).map(({ data, body }): SearchDocument => {
    const url = toPath(articleRoute(data.slug));
    return {
      url,
      title: data.title,
      englishTitle: data.englishTitle,
      summary: data.summary,
      category: getCategory(data.category).name,
      updatedAt: data.updatedAt,
      terms: [...new Set([...data.tags, ...data.searchTerms])],
      questions: extractQuestions(body ?? '').map(({ id, question }) => ({
        url: `${url}#${id}`,
        question,
      })),
    };
  });
  return Response.json(documents);
};
