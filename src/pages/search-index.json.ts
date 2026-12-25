import type { APIRoute } from 'astro';
import { DANGER_SECTION_ID } from '../config/article-sections.ts';
import { getCategory } from '../config/categories.ts';
import { extractPassages, extractQuestions } from '../lib/articles/body-rules.ts';
import { getArticles } from '../lib/articles/published.ts';
import type { SearchDocument } from '../lib/search.ts';
import { articleRoute, toPath } from '../lib/url.ts';

export const GET: APIRoute = async () => {
  const documents = (await getArticles()).map(({ data, body = '' }): SearchDocument => {
    const url = toPath(articleRoute(data.slug));
    const link = (label: string, items: { id: string; text: string }[]) =>
      items.map(({ id, text }) => ({ url: `${url}#${id}`, label, text }));

    const passages = extractPassages(body);
    const isDanger = ({ id }: { id: string }) => id === DANGER_SECTION_ID;

    return {
      url,
      title: data.title,
      englishTitle: data.englishTitle,
      summary: data.summary,
      category: getCategory(data.category).name,
      updatedAt: data.updatedAt,
      terms: [...new Set([...data.tags, ...data.searchTerms])],
      questions: extractQuestions(body).map(({ id, ...question }) => ({
        url: `${url}#${id}`,
        ...question,
      })),
      passages: [
        ...link('就醫警訊', passages.filter(isDanger)),
        { url, label: '適用限制', text: data.scopeNote },
        ...link('內文提到', data.keyPoints.map((text) => ({ id: 'key-points', text }))),
        ...link('內文提到', passages.filter((passage) => !isDanger(passage))),
      ],
    };
  });
  return Response.json(documents);
};
