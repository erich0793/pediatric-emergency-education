import type { APIRoute } from 'astro';
import { getArticles } from '../lib/articles/published.ts';
import { groupBySymptom } from '../lib/articles/symptoms.ts';
import { articleRoute, toAbsoluteUrl } from '../lib/url.ts';

const staticRoutes = ['/', '/articles/', '/about/', '/disclaimer/', '/privacy/'];

export const GET: APIRoute = async () => {
  const articles = await getArticles();
  const symptomRoutes = groupBySymptom(articles)
    .filter(({ hasPage }) => hasPage)
    .map(({ route }) => route);
  const entries = [
    ...[...staticRoutes, ...symptomRoutes].map((route) => `  <url><loc>${toAbsoluteUrl(route)}</loc></url>`),
    ...articles.map(
      ({ data }) =>
        `  <url><loc>${toAbsoluteUrl(articleRoute(data.slug))}</loc><lastmod>${data.updatedAt}</lastmod></url>`,
    ),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
