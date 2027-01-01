import type { APIRoute } from 'astro';
import { getArticles, getNotes } from '../lib/articles/published.ts';
import { groupBySymptom } from '../lib/articles/symptoms.ts';
import { articleRoute, noteRoute, NOTES_ROUTE, toAbsoluteUrl } from '../lib/url.ts';

const staticRoutes = ['/', '/articles/', '/about/', '/disclaimer/', '/privacy/'];

export const GET: APIRoute = async () => {
  const articles = await getArticles();
  const notes = await getNotes();
  const symptomRoutes = groupBySymptom(articles)
    .filter(({ hasPage }) => hasPage)
    .map(({ route }) => route);
  const noteRoutes = notes.length > 0 ? [NOTES_ROUTE] : [];
  const dated = [
    ...articles.map(({ data }) => ({ route: articleRoute(data.slug), updatedAt: data.updatedAt })),
    ...notes.map(({ data }) => ({ route: noteRoute(data.slug), updatedAt: data.updatedAt })),
  ];
  const entries = [
    ...[...staticRoutes, ...symptomRoutes, ...noteRoutes].map(
      (route) => `  <url><loc>${toAbsoluteUrl(route)}</loc></url>`,
    ),
    ...dated.map(
      ({ route, updatedAt }) =>
        `  <url><loc>${toAbsoluteUrl(route)}</loc><lastmod>${updatedAt}</lastmod></url>`,
    ),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
